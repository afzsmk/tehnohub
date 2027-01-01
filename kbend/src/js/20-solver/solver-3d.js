/* 20-solver: 3D-решатель последовательности гибки дерева граней с подбором секций пуансона. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var treeModel = KB.model.tree;
    var punchSegments = KB.solver.punchSegments;
    var kin3D = KB.solver.kinematics3D;

    var SIDE_YAW_DEG = {
        right:  0,
        top:    90,
        left:   180,
        bottom: 270
    };

    function computeStepYawDeg(side, partTurned) {
        var base = SIDE_YAW_DEG[side] || 0;
        return (base + (partTurned ? 180 : 0)) % 360;
    }

    // Строит эвристические порядки гибки для коробочек и кассет:
    // 1. От листьев к корню (глубокие отбортовки/ушки -> длинные стенки -> короткие стенки)
    // 2. От листьев к корню (глубокие -> короткие стенки -> длинные стенки)
    // 3. Обратный порядок на каждом уровне
    function buildHeuristicOrders(bends) {
        var orders = [];
        var byDepthLongFirst = bends.slice().sort(function (a, b) {
            if (b.depth !== a.depth) return b.depth - a.depth;
            if (Math.abs(b.edgeLength - a.edgeLength) > 0.5) return b.edgeLength - a.edgeLength;
            return a.bendIndex - b.bendIndex;
        }).map(function (b) { return b.bendIndex; });
        orders.push(byDepthLongFirst);

        var byDepthShortFirst = bends.slice().sort(function (a, b) {
            if (b.depth !== a.depth) return b.depth - a.depth;
            if (Math.abs(b.edgeLength - a.edgeLength) > 0.5) return a.edgeLength - b.edgeLength;
            return a.bendIndex - b.bendIndex;
        }).map(function (b) { return b.bendIndex; });
        orders.push(byDepthShortFirst);

        var bySidePairA = bends.slice().sort(function (a, b) {
            if (b.depth !== a.depth) return b.depth - a.depth;
            var pa = (a.side === 'top' || a.side === 'bottom') ? 0 : 1;
            var pb = (b.side === 'top' || b.side === 'bottom') ? 0 : 1;
            if (pa !== pb) return pa - pb;
            return a.bendIndex - b.bendIndex;
        }).map(function (b) { return b.bendIndex; });
        orders.push(bySidePairA);

        var bySidePairB = bends.slice().sort(function (a, b) {
            if (b.depth !== a.depth) return b.depth - a.depth;
            var pa = (a.side === 'left' || a.side === 'right') ? 0 : 1;
            var pb = (b.side === 'left' || b.side === 'right') ? 0 : 1;
            if (pa !== pb) return pa - pb;
            return a.bendIndex - b.bendIndex;
        }).map(function (b) { return b.bendIndex; });
        orders.push(bySidePairB);

        var seen = {};
        var unique = [];
        for (var i = 0; i < orders.length; i++) {
            var key = orders[i].join(',');
            if (!seen[key]) {
                seen[key] = true;
                unique.push(orders[i]);
            }
        }
        return unique;
    }

    function solveTreeSequence(tree, geom, options) {
        var bends = treeModel.listBends(tree);
        if (!tree || !geom || bends.length === 0) {
            return { isFeasible: true, sequence: [], message: 'Нет гибов' };
        }

        var opts = options || {};
        var manualPunch = opts.manualPunch || 'auto';
        // В дереве одна пара инструментов применяется ко всей последовательности.
        var modesToTry = manualPunch === 'auto' ? ['gooseneck', 'acute'] : [manualPunch];
        var problem;
        modesToTry = modesToTry.filter(function (mode) {
            problem = KB.model.geometry.angleProblem(geom, bends, mode === 'acute' ? 60 : 85);
            return !problem;
        });
        if (!modesToTry.length) return { isFeasible: false, sequence: [], failure:{kind:'angle',bendIdx: +(problem.match(/Гиб (\d+)/)||[0,1])[1]-1}, message: problem };
        var numBends = bends.length;
        var targetBendDegs = new Array(numBends);
        for (var i = 0; i < numBends; i++) {
            targetBendDegs[i] = (geom.bends[i] ? geom.bends[i].bendAngleDeg : (180 - bends[i].angle));
        }

        // Предварительная проверка готовой 3D-детали на самопересечение граней (металл в металл)
        var finalKin = kin3D.computeTreeKinematics(tree, geom, targetBendDegs, -1, 1.0, false);
        if (finalKin) {
            var finalSelfHit = kin3D.checkSelfCollisions3D(finalKin.faces, geom.S);
            if (finalSelfHit && finalSelfHit.collides) {
                return {
                    isFeasible: false,
                    sequence: [],
                    failure:{kind:'self',...finalSelfHit},message: 'Самопересечение граней: ' + finalSelfHit.label
                };
            }
        }

        var anglesByMask = new Map();
        function formedAnglesForMask(mask) {
            var arr = anglesByMask.get(mask);
            if (!arr) {
                arr = new Array(numBends);
                for (var k = 0; k < numBends; k++) {
                    arr[k] = (mask & (1 << k)) ? targetBendDegs[k] : 0;
                }
                anglesByMask.set(mask, arr);
            }
            return arr;
        }

        var stepMemo = new Map();
        var stepComputations = 0, exhausted = false;

        function computeStep(mode, mask, prevYaw, bIdx) {
            var key = mode + '|' + mask + '|' + prevYaw + '|' + bIdx;
            var cached = stepMemo.get(key);
            if (cached) return cached;
            stepComputations++;

            var bInfo = bends[bIdx];
            var bAngle = bInfo.angle;
            var isAcuteAngle = bAngle < 85;
            var targetDeg = targetBendDegs[bIdx];
            var formed = formedAnglesForMask(mask);

            var pTypes;
            if (mode === 'gooseneck') {
                if (isAcuteAngle) {
                    var acuteErr = { feasible: false, candidate: null, failReason: bInfo.label + ': угол ' + bAngle + '° требует острый пуансон' };
                    stepMemo.set(key, acuteErr);
                    return acuteErr;
                }
                pTypes = ['gooseneck'];
            } else if (mode === 'acute') {
                pTypes = ['acute'];
            } else {
                pTypes = isAcuteAngle ? ['acute'] : ['gooseneck', 'acute'];
            }

            // Предпочитаем ориентацию с минимальным поворотом относительно предыдущего шага
            var turnOrder = [false, true];
            if (computeStepYawDeg(bInfo.side, true) === prevYaw) {
                turnOrder = [true, false];
            }

            var bestCandidate = null, failure = null;
            function capture(hit,turn,punchType,stage,progress,offset,prior,plan){
                failure={kind:hit.tool||'sections',hit,bendIdx:bIdx,partTurned:turn,punchType,stage,progress,offset,prior,punchPlan:plan||null};
            }
            var cleanFound = false;
            var failReason = '';

            function rememberFailure(res) {
                if (res.tool === 'self') {
                    failReason = 'самопересечение (' + res.label + ')';
                } else if (res.tool === 'die_support') {
                    failReason = bInfo.label + ': ' + res.label;
                } else {
                    var tName = res.tool === 'ram' ? 'с верхней балкой'
                        : (res.tool === 'bed' ? 'со столом пресса'
                        : (res.tool === 'die' ? 'с матрицей' : 'с пуансоном'));
                    failReason = bInfo.label + ': коллизия ' + tName + ' (' + res.label + ')';
                }
            }

            for (var pi = 0; pi < pTypes.length; pi++) {
                var pType = pTypes[pi];
                var isAcuteTool = (pType === 'acute');

                for (var ti = 0; ti < turnOrder.length; ti++) {
                    var turn = turnOrder[ti];

                    // 1. Вычисляем кинематику на конце гиба (progress=1), чтобы точно оценить окно для секций пуансона
                    var kinEnd = kin3D.computeTreeKinematics(tree, geom, formed, bIdx, 1.0, turn);
                    var kinStart = kin3D.computeTreeKinematics(tree, geom, formed, bIdx, 0.0, turn);

                    // Объединяем ограничения окна по Z на старте и финише гиба
                    var winStart = kinStart.clearanceWindow;
                    var winEnd = kinEnd.clearanceWindow;
                    var mergedWin = {
                        zMin: Math.max(winStart.zMin, winEnd.zMin),
                        zMax: Math.min(winStart.zMax, winEnd.zMax),
                        constrainedLeft: winStart.constrainedLeft || winEnd.constrainedLeft,
                        constrainedRight: winStart.constrainedRight || winEnd.constrainedRight,
                        needLeftHorn: winStart.needLeftHorn || winEnd.needLeftHorn,
                        needRightHorn: winStart.needRightHorn || winEnd.needRightHorn
                    };

                    var punchPlan = punchSegments.selectPunchSegments(kinEnd.activeEdgeLength || bInfo.edgeLength, mergedWin);
                    if (!punchPlan.ok) { capture({tool:"sections",label:punchPlan.reason},turn,pType,"plan",0,35,null,punchPlan);
                        failReason = bInfo.label + ': ' + (punchPlan.reason || 'не удаётся подобрать секции пуансона');
                        continue;
                    }

                    // 2. Проверка подвода пуансона (progress = 0, offset = 35 -> 0)
                    var stepOk = true;
                    var approachOffsets = [35, 17.5, 0];
                    for (var ao = 0; ao < approachOffsets.length; ao++) {
                        var resA = kin3D.checkTreeCollision3D(kinStart, geom, punchPlan, pType, isAcuteTool, approachOffsets[ao]);
                        if (resA.collides) {
                            stepOk = false;
                            capture(resA,turn,pType,"approach",0,approachOffsets[ao],ao?[0,approachOffsets[ao-1]]:null,punchPlan);rememberFailure(resA);
                            break;
                        }
                    }

                    // 3. Проверка хода гибки (progress = 0 -> 1)
                    if (stepOk) {
                        var samples = Math.max(8, Math.ceil(targetDeg / 10));
                        for (var sm = 1; sm <= samples; sm++) {
                            var pr = sm / samples;
                            var kinCur = (sm === samples) ? kinEnd : kin3D.computeTreeKinematics(tree, geom, formed, bIdx, pr, turn);
                            var resB = kin3D.checkTreeCollision3D(kinCur, geom, punchPlan, pType, isAcuteTool, 0);
                            if (resB.collides) {
                                stepOk = false;
                                capture(resB,turn,pType,"bend",pr,0,[(sm-1)/samples,0],punchPlan);rememberFailure(resB);
                                break;
                            }
                        }
                    }
                    if (!stepOk) continue;

                    // 4. Проверка отвода пуансона (progress = 1, offset = 0 -> 35)
                    var withdrawalCollision = false;
                    for (var wo = 1; wo <= 4; wo++) {
                        var wOff = 35 * wo / 4;
                        var resW = kin3D.checkTreeCollision3D(kinEnd, geom, punchPlan, pType, isAcuteTool, wOff);
                        if (resW.collides && (resW.tool === 'punch' || resW.tool === 'ram')) {
                            withdrawalCollision = true;
                        } else if (resW.collides) {
                            stepOk = false;
                            capture(resW,turn,pType,"withdraw",1,wOff,[1,35*(wo-1)/4],punchPlan);rememberFailure(resW);
                            break;
                        }
                    }
                    if (!stepOk) continue;

                    var yawDeg = computeStepYawDeg(bInfo.side, turn);
                    var cand = {
                        bendIdx: bIdx,
                        bendIndex: bIdx,
                        bendId: bInfo.bendId,
                        label: bInfo.label,
                        side: bInfo.side,
                        partTurned: turn,
                        yawDeg: yawDeg,
                        turnBeforeStep: (yawDeg !== prevYaw),
                        punchType: pType,
                        punchPlan: punchPlan,
                        isAcute: isAcuteTool,
                        withdrawalCollision: withdrawalCollision,
                        angleDeg: targetDeg
                    };

                    if (!bestCandidate || (bestCandidate.withdrawalCollision && !withdrawalCollision)) {
                        bestCandidate = cand;
                    }
                    if (!withdrawalCollision) {
                        cleanFound = true;
                        break;
                    }
                }
                if (cleanFound) break;
            }

            var entry = bestCandidate
                ? { feasible: true, candidate: bestCandidate, failReason: '' }
                : { feasible: false, candidate: null, failure, failReason: failReason || (bInfo.label + ': не найдено безопасное положение') };
            stepMemo.set(key, entry);
            return entry;
        }

        function formatSuccess(seq) {
            var seqStr = seq.map(function (s) {
                var tag = 'Г' + (s.bendIndex + 1);
                if (s.punchPlan && s.punchPlan.isSegmented) {
                    tag += '[' + s.punchPlan.totalWidth + ']';
                }
                return tag;
            }).join(' → ');
            var segCount = seq.filter(function (s) { return s.punchPlan && s.punchPlan.isSegmented; }).length;
            var segNote = segCount > 0 ? (' · наборный пуансон (' + segCount + ' шаг.)') : '';
            var retractBends = seq.filter(function (s) { return s.withdrawalCollision; }).map(function (s) { return s.bendIndex + 1; });
            var retractNote = retractBends.length ? (' · контакт при отводе: Г' + retractBends.join(', Г')) : '';
            return {
                isFeasible: true,
                sequence: seq,
                message: 'Выполнима: ' + seqStr + segNote + retractNote
            };
        }

        var heuristicOrders = buildHeuristicOrders(bends);
        var bestSeq = null;
        var bestScore = -1;
        var worstFailReason = "", rejected = null;

        // 1. Быстрые эвристические проходы ("от листьев к корню")
        for (var m = 0; m < modesToTry.length; m++) {
            var mode = modesToTry[m];
            for (var hi = 0; hi < heuristicOrders.length; hi++) {
                var order = heuristicOrders[hi];
                var mask = 0;
                var prevYaw = 0;
                var seq = [];
                var failed = false;

                for (var step = 0; step < order.length; step++) {
                    var bIdx = order[step];
                    var st = computeStep(mode, mask, prevYaw, bIdx);
                    if (!st.feasible) {
                        failed = true;
                        if (step > bestScore) {
                            bestScore = step;
                            bestSeq = seq.slice();
                            rejected = st.failure || {kind:'angle',bendIdx:bIdx};
                            worstFailReason = st.failReason;
                        }
                        break;
                    }
                    var cand = Object.assign({}, st.candidate);
                    if (step === 0) cand.turnBeforeStep = false;
                    seq.push(cand);
                    mask |= (1 << bIdx);
                    prevYaw = cand.yawDeg;
                }
                if (!failed) return formatSuccess(seq);
            }
        }

        // 2. Резервный DFS с мемоизацией по маске (для сложных нестандартных коробок до 13 гибов)
        var MAX_DFS_BENDS = 13;
        var STEP_BUDGET = 4000;
        var dfsStart = stepComputations;

        if (numBends <= MAX_DFS_BENDS) {
            var fullMask = (1 << numBends) - 1;
            var priorityOrder = heuristicOrders[0];
            var rank = new Array(numBends);
            for (var r = 0; r < numBends; r++) rank[priorityOrder[r]] = r;

            for (var dm = 0; dm < modesToTry.length; dm++) {
                var dMode = modesToTry[dm];
                var dead = new Set();
                var path = [];
                var aborted = false;

                var dfs = function (mask, prevYaw) {
                    if (mask === fullMask) return path.slice();
                    if (aborted) return null;
                    var sKey = mask + '|' + prevYaw;
                    if (dead.has(sKey)) return null;

                    var cands = [];
                    for (var b = 0; b < numBends; b++) {
                        if (!(mask & (1 << b))) cands.push(b);
                    }
                    cands.sort(function (a, b) { return rank[a] - rank[b]; });

                    for (var ci = 0; ci < cands.length; ci++) {
                        if (stepComputations - dfsStart >= STEP_BUDGET) {
                            aborted = true; exhausted = true;
                            return null;
                        }
                        var bIdx = cands[ci];
                        var st = computeStep(dMode, mask, prevYaw, bIdx);
                        if (!st.feasible) continue;
                        var cObj = Object.assign({}, st.candidate);
                        if (path.length === 0) cObj.turnBeforeStep = false;
                        path.push(cObj);
                        var res = dfs(mask | (1 << bIdx), cObj.yawDeg);
                        if (res) return res;
                        path.pop();
                    }
                    dead.add(sKey);
                    return null;
                };

                var foundSeq = dfs(0, 0);
                if (foundSeq) return formatSuccess(foundSeq);
            }
        }

        return {
            isFeasible: false,
            sequence: bestSeq || [],
            failure:rejected, incomplete:exhausted||numBends>13,
            message: (exhausted||numBends>13) ? ('Достигнут предел поиска. '+worstFailReason) : worstFailReason ? ('Невыполнима (' + worstFailReason + ')') : 'Коллизия инструмента'
        };
    }

    KB.solver = KB.solver || {};
    KB.solver.solveTree = solveTreeSequence;
})(typeof window !== 'undefined' ? window : globalThis);
