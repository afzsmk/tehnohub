/* 20-solver: поиск последовательности гибов и вердикт выполнимости.
 * Чистые функции: без DOM, Three.js и глобального состояния.
 */
(function (KB) {
    "use strict";

    const kinematics = KB.solver.kinematics;

    function solve(geom, dims, options) {
        if (!geom || !dims || dims.bends.length === 0) {
            return { isFeasible: true, sequence: [], message: 'Нет гибов' };
        }

        const forced=options?.manualPunch;
        const angleError=type=>KB.model.geometry.angleProblem(geom,dims.bends,type==='acute'?60:85);
        const problem=forced&&forced!=='auto'?angleError(forced):(angleError('gooseneck')&&angleError('acute'));
        if (problem) return { isFeasible: false, sequence: [], failure:{kind:'angle',bendIdx: +(problem.match(/Гиб (\d+)/)||[0,1])[1]-1}, message: problem };
        const opts = options || {};
        const manualPunch = opts.manualPunch || 'auto';

        const numBends = dims.bends.length;
        const indices = [];
        for (let i = 0; i < numBends; i++) indices.push(i);

        const permutations = [];

        const outsideIn = [];
        let l = 0, r = numBends - 1;
        while (l <= r) {
            if (l === r) outsideIn.push(l);
            else { outsideIn.push(l); outsideIn.push(r); }
            l++; r--;
        }
        permutations.push(outsideIn);

        const outsideInR = [];
        l = 0; r = numBends - 1;
        while (l <= r) {
            if (l === r) outsideInR.push(r);
            else { outsideInR.push(r); outsideInR.push(l); }
            l++; r--;
        }
        permutations.push(outsideInR);

        permutations.push([...indices]);
        permutations.push([...indices].reverse());

        function permute(arr, m = []) {
            if (arr.length === 0) {
                permutations.push(m);
            } else {
                for (let i = 0; i < arr.length; i++) {
                    const curr = arr.slice();
                    const next = curr.splice(i, 1);
                    permute(curr.slice(), m.concat(next));
                }
            }
        }
        if (numBends <= 6) {
            permute(indices);
        }

        const seen = new Set();
        const uniquePerms = [];
        for (const p of permutations) {
            const key = p.join(',');
            if (!seen.has(key)) {
                seen.add(key);
                uniquePerms.push(p);
            }
        }

        const targetBendDegs = new Array(numBends);
        for (let i = 0; i < numBends; i++) targetBendDegs[i] = geom.bends[i].bendAngleDeg;

        // Предварительная проверка готового 1D-профиля на самопересечение полок (металл в металл)
        const finalSelfHit = kinematics.checkProfileSelfCollision2D(geom, dims, targetBendDegs);
        if (finalSelfHit && finalSelfHit.collides) {
            return {
                isFeasible: false,
                sequence: [], failure:{kind:"self",...finalSelfHit},
                message: 'Самопересечение полок: ' + finalSelfHit.label
            };
        }

        const keepRegion = kinematics.computeCollisionKeepRegion(geom);

        const anglesByMask = new Map();
        function formedAnglesForMask(mask) {
            let arr = anglesByMask.get(mask);
            if (!arr) {
                arr = new Array(numBends);
                for (let i = 0; i < numBends; i++) arr[i] = (mask & (1 << i)) ? targetBendDegs[i] : 0;
                anglesByMask.set(mask, arr);
            }
            return arr;
        }

        // Мемоизация результата шага: состояние полностью определяется набором
        // уже сформированных гибов (маска), ориентацией детали и номером гиба.
        const stepMemo = new Map();

        // Счётчик реально вычисленных шагов. Используется лимитом резервного
        // поиска, чтобы время расчёта не зависело от машины.
        let stepComputations = 0, exhausted = false;

        function computeStep(mode, mask, previousTurned, bIdx) {
            const key = mode + '|' + mask + '|' + (previousTurned ? 1 : 0) + '|' + bIdx;
            const cached = stepMemo.get(key);
            if (cached) return cached;
            stepComputations++;

            const bAngle = dims.bends[bIdx].angle;
            const targetBendDeg = targetBendDegs[bIdx];

            const profiles = new Map();
            const getProfile = progress => {
                let pr = profiles.get(progress);
                if (!pr) {
                    pr = kinematics.getKinematicProfile2D(geom, dims, formedAnglesForMask(mask), bIdx, progress, keepRegion);
                    profiles.set(progress, pr);
                }
                return pr;
            };
            const checkAt = (progress, turn, pType, offset) =>
                kinematics.checkKinematicCollision(getProfile(progress), geom, dims, bIdx, turn, pType, offset);

            let pTypes = [];
            if (mode === 'gooseneck') {
                if (bAngle < 85) {
                    const entry = { feasible: false, candidate: null, failReason: `Гиб ${bIdx + 1}: угол ${bAngle}° требует острый пуансон` };
                    stepMemo.set(key, entry);
                    return entry;
                }
                pTypes = ['gooseneck'];
            } else if (mode === 'acute') {
                pTypes = ['acute'];
            } else {
                // Авто: гусёк, если он берёт деталь целиком; иначе прямой.
                // Порядок тот же, что у modesToTry: режим проверяется для всей
                // детали, чтобы не менять пуансон посреди детали.
                pTypes = (bAngle < 85) ? ['acute'] : ['gooseneck', 'acute'];
            }
            let bestCandidate = null, failure = null;
            function capture(hit,turn,punchType,stage,progress,offset,prior,plan){
                failure={kind:hit.tool||'sections',hit,bendIdx:bIdx,partTurned:turn,punchType,stage,progress,offset,prior,punchPlan:plan||null};
            }
            let cleanCandidateFound = false;
            let failReason = '';

            const rememberFailure = res => {
                if (res.tool === 'die_support') {
                    failReason = `Гиб ${bIdx + 1}: ${res.label}`;
                } else {
                    const tName = (res.tool === 'ram') ? 'с верхней балкой' : (res.tool === 'bed' ? 'со столом пресса' : (res.tool === 'die' ? 'с матрицей' : 'с пуансоном'));
                    failReason = `Гиб ${bIdx + 1}: коллизия ${tName} (${res.label})`;
                }
            };

            for (const pType of pTypes) {
                for (const turn of [previousTurned, !previousTurned]) {
                    let stepOk = true;
                    const approachOffsets = [35, 26.25, 17.5, 8.75, 0];
                    for (const offset of approachOffsets) {
                        const res = checkAt(0, turn, pType, offset);
                        if (res.collides) {
                            stepOk = false;
                            capture(res,turn,pType,"approach",0,offset,offset===35?null:[0,offset+8.75]);rememberFailure(res);
                            break;
                        }
                    }

                    if (stepOk) {
                        const sampleCount = Math.max(12, Math.ceil(targetBendDeg / 2));
                        for (let sample = 0; sample <= sampleCount; sample++) {
                            const progress = sample / sampleCount;
                            const res = checkAt(progress, turn, pType, 0);
                            if (res.collides) {
                                stepOk = false;
                                capture(res,turn,pType,"bend",progress,0,[Math.max(0,(sample-1)/sampleCount),0]);rememberFailure(res);
                                break;
                            }
                        }
                    }
                    if (!stepOk) continue;

                    let withdrawalCollision = false;
                    for (let sample = 1; sample <= 7; sample++) {
                        const offset = 35 * sample / 7;
                        const res = checkAt(1, turn, pType, offset);
                        if (res.collides && (res.tool === 'punch' || res.tool === 'ram')) {
                            withdrawalCollision = true;
                        } else if (res.collides) {
                            stepOk = false;
                            capture(res,turn,pType,"withdraw",1,offset,[1,offset-5]);rememberFailure(res);
                            break;
                        }
                    }
                    if (!stepOk) continue;

                    const candidate = { partTurned: turn, turnBeforeStep: turn !== previousTurned, punchType: pType, withdrawalCollision: withdrawalCollision };
                    if (!bestCandidate || (bestCandidate.withdrawalCollision && !withdrawalCollision)) {
                        bestCandidate = candidate;
                    }
                    if (!withdrawalCollision) {
                        cleanCandidateFound = true;
                        break;
                    }
                }
                if (cleanCandidateFound) break;
            }

            const entry = bestCandidate
                ? { feasible: true, candidate: bestCandidate, failReason: '' }
                : { feasible: false, candidate: null, failure, failReason: failReason || `Гиб ${bIdx + 1}: не найдено безопасное положение детали` };
            stepMemo.set(key, entry);
            return entry;
        }

        function successResult(seq) {
            const seqStr = seq.map(s => {
                let str = (s.bendIdx + 1) + (s.turnBeforeStep ? ' ↻дет.' : '');
                if (s.punchType === 'acute' && dims.bends[s.bendIdx].angle >= 85) {
                    str += ' [Прямой]';
                }
                return str;
            }).join(' → ');
            const retractBends = seq.filter(s => s.withdrawalCollision).map(s => s.bendIdx + 1);
            const retractNote = retractBends.length
                ? ` · Контакт при отводе на гибах ${retractBends.join(', ')} (не блокирует)`
                : '';
            return {
                isFeasible: true,
                sequence: seq,
                message: `Выполнима: ${seqStr}${retractNote}`
            };
        }

        // Для 7–13 гибов четырёх эвристик не хватает: возможен ложный вердикт
        // «Невыполнима». Если эвристики не нашли решение, перебираем остальные
        // порядки по состояниям (маска сформированных гибов + ориентация
        // детали), а не все перестановки. Состояния мемоизируются, поэтому
        // поиск остаётся ограниченным даже для 10–13 гибов.
        //
        // Лимит считается в вычисленных шагах, а не в миллисекундах: результат
        // не зависит от скорости машины. Число состояний растёт вдвое с каждым
        // гибом, поэтому и лимит удваивается. При исчерпании лимита вердикт и
        // текст остаются прежними, как и до появления резервного поиска.
        const FALLBACK_MAX_BENDS = 13;
        const FALLBACK_STEP_BUDGET_BASE = 6000;
        const FALLBACK_STEP_BUDGET = FALLBACK_STEP_BUDGET_BASE * Math.pow(2, Math.max(0, numBends - 12));
        let fallbackStartComputations = null;
        function searchRemainingOrders(mode) {
            if (numBends <= 6 || numBends > FALLBACK_MAX_BENDS) return null;
            if (fallbackStartComputations === null) fallbackStartComputations = stepComputations;

            const fullMask = (1 << numBends) - 1;
            const deadStates = new Set();
            const path = [];
            const orderRank = new Array(numBends);
            outsideIn.forEach((idx, rank) => { orderRank[idx] = rank; });
            let aborted = false;

            function dfs(mask, previousTurned) {
                if (mask === fullMask) return path.slice();
                if (aborted) return null;

                const stateKey = mask + '|' + (previousTurned ? 1 : 0);
                if (deadStates.has(stateKey)) return null;

                const candidates = [];
                for (let b = 0; b < numBends; b++) {
                    if (!(mask & (1 << b))) candidates.push(b);
                }
                candidates.sort((a, b) => orderRank[a] - orderRank[b]);

                for (const bIdx of candidates) {
                    if (stepComputations - fallbackStartComputations >= FALLBACK_STEP_BUDGET) {
                        aborted = true; exhausted = true;
                        return null;
                    }
                    const st = computeStep(mode, mask, previousTurned, bIdx);
                    if (!st.feasible) continue;
                    const cand = st.candidate;
                    path.push({
                        bendIdx: bIdx,
                        partTurned: cand.partTurned,
                        turnBeforeStep: cand.turnBeforeStep,
                        punchType: cand.punchType,
                        withdrawalCollision: cand.withdrawalCollision,
                        isAcute: (cand.punchType === 'acute'),
                        angleDeg: targetBendDegs[bIdx]
                    });
                    const found = dfs(mask | (1 << bIdx), cand.partTurned);
                    if (found) return found;
                    path.pop();
                }

                deadStates.add(stateKey);
                return null;
            }

            return dfs(0, false);
        }

        let bestSeq = null;
        let bestScore = -1;
        let worstFailReason = "", rejected = null;

        let modesToTry = [];
        if (manualPunch === 'gooseneck') {
            modesToTry = ['gooseneck'];
        } else if (manualPunch === 'acute') {
            modesToTry = ['acute'];
        } else {
            // Авто: гусёк, если он берёт деталь целиком; иначе прямой —
            // чтобы оператор не тратил время на смену пуансона посреди
            // детали. Режимы проверяются для всей детали, а не для каждого
            // гиба по отдельности.
            modesToTry = ['gooseneck', 'acute'].filter(k=>!angleError(k));
        }

        // Сначала эвристики для всех режимов: если порядок находится ими,
        // результат совпадает с поведением до появления резервного поиска.
        for (const mode of modesToTry) {
            for (const perm of uniquePerms) {
                let mask = 0;
                let previousTurned = false;
                const seq = [];
                let failed = false;
                let failReason = '';

                for (let step = 0; step < perm.length; step++) {
                    const bIdx = perm[step];
                    const st = computeStep(mode, mask, previousTurned, bIdx);
                    if (!st.feasible) {
                        failed = true;
                        failReason = st.failReason;
                        if (step > bestScore) {
                            bestScore = step;
                            bestSeq = seq.slice();
                            rejected = st.failure || {kind:'angle',bendIdx:bIdx};
                            worstFailReason = failReason;
                        }
                        break;
                    }
                    const cand = st.candidate;
                    seq.push({
                        bendIdx: bIdx,
                        partTurned: cand.partTurned,
                        turnBeforeStep: cand.turnBeforeStep,
                        punchType: cand.punchType,
                        withdrawalCollision: cand.withdrawalCollision,
                        isAcute: (cand.punchType === 'acute'),
                        angleDeg: targetBendDegs[bIdx]
                    });
                    mask |= (1 << bIdx);
                    previousTurned = cand.partTurned;
                }

                if (!failed) {
                    return successResult(seq);
                }
            }
        }

        // Резервный поиск запускается только когда ни одна эвристика не
        // нашла порядок. Бюджет шагов общий на все режимы, поэтому время
        // расчёта ограничено независимо от выбранного пуансона.
        for (const mode of modesToTry) {
            const fallbackSeq = searchRemainingOrders(mode);
            if (fallbackSeq) return successResult(fallbackSeq);
        }

        return {
            isFeasible: false,
            sequence: bestSeq || [],
            failure:rejected, incomplete:exhausted||numBends>13,
            message: (exhausted||numBends>13) ? ('Достигнут предел поиска. '+worstFailReason) : worstFailReason ? `Невыполнима (${worstFailReason})` : 'Коллизия инструмента'
        };
    }

    KB.solver.solve = solve;
})((typeof window !== 'undefined' ? window : globalThis).KB = (typeof window !== 'undefined' ? window : globalThis).KB || {});

