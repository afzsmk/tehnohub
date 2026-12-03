/* 90-app: сборка приложения, события, переключение режимов 1D/3D, redraw и экспорт. */
(function (KB) {
    "use strict";

    var S = KB.state;
    var materialData = KB.core.constants.materialData;
    var svg = document.getElementById('flatSvg');
    var redrawScheduled = false;
    var redrawDeferSolver = false;

    window.addEventListener('error', function (e) {
        console.error('BENDER ERROR:', e.error || e.message);
    });

    function getMaterialKey() { return document.getElementById('material').value; }
    function getThickness() { return Math.min(7, Math.max(0.5, parseFloat(document.getElementById('thickness').value) || 0)); }
    function getBendLength() { return Math.min(4150, Math.max(10, parseFloat(document.getElementById('bendLength').value) || 100)); }
    function getBendAngles() { return S.bends.map(function (b) { return 180 - Math.min(170, Math.max(10, b.angle)); }); }
    function getExternalAngles() { return S.bends.map(function (b) { return b.angle; }); }

    function deepCopySegments() { return S.segments.map(function (s) { return { length: s.length }; }); }
    function deepCopyBends() { return S.bends.map(function (b) { return { angle: b.angle, direction: b.direction }; }); }

    function getProfileDims() {
        if (S.mode === 'box' && S.sheetTree) {
            var treeBends = KB.model.tree.listBends(S.sheetTree);
            return {
                mode: 'box',
                tree: S.sheetTree,
                segments: [{ length: S.sheetTree.root.width }],
                bends: treeBends.map(function (b) {
                    return { angle: b.angle, direction: b.direction, edgeLength: b.edgeLength, label: b.label };
                })
            };
        }
        return { mode: 'profile', segments: deepCopySegments(), bends: deepCopyBends() };
    }

    function calculateGeometry() {
        var bendsInput;
        var bendAngles;
        if (S.mode === 'box' && S.sheetTree) {
            var treeBends = KB.model.tree.listBends(S.sheetTree);
            bendsInput = treeBends;
            bendAngles = KB.model.geometry.getBendAngles(treeBends);
        } else {
            bendsInput = S.bends;
            bendAngles = getBendAngles();
        }
        var geom = KB.model.geometry.calculate({
            materialKey: getMaterialKey(),
            thickness: getThickness(),
            manualDie: S.manualDie,
            bends: bendsInput,
            bendAngles: bendAngles
        });
        if (!geom) return null;
        document.getElementById('resDieSelect').value = geom.V;
        return geom;
    }

    function computeFlatLength(geom, dims) {
        return KB.model.geometry.computeFlatLength(geom, dims);
    }

    function validate(geom, dims, forceKN, forceTon, forcePerMeter, flatPattern) {
        if (S.mode === 'box' && S.sheetTree) {
            return KB.model.validation.validateTree(S.sheetTree, geom, flatPattern, {
                forceKN: forceKN,
                forceTon: forceTon,
                forcePerMeter: forcePerMeter
            });
        }
        return KB.model.validation.validate(geom, dims, {
            forceKN: forceKN,
            forceTon: forceTon,
            forcePerMeter: forcePerMeter
        });
    }

    function getAngleForceFactor(externalAngleDeg) {
        return KB.model.geometry.getAngleForceFactor(externalAngleDeg);
    }

    // ===== Переключение режимов 1D-Профиль / 3D-Коробочка =====
    function setMode(nextMode, skipRedraw) {
        S.mode = (nextMode === 'box') ? 'box' : 'profile';
        S.selectedBendIdx = -1;
        S.simSolverSignature = '';

        var isBox = (S.mode === 'box');
        var btnProfile = document.getElementById('modeProfileBtn');
        var btnBox = document.getElementById('modeBoxBtn');
        if (btnProfile) btnProfile.classList.toggle('active', !isBox);
        if (btnBox) btnBox.classList.toggle('active', isBox);

        var bendLenGroup = document.getElementById('bendLengthGroup');
        var presets1DGroup = document.getElementById('presets1DGroup');
        var bendEditorEl = document.getElementById('bendEditor');
        var treeEditorEl = document.getElementById('treeEditor');

        if (bendLenGroup) bendLenGroup.style.display = isBox ? 'none' : '';
        if (presets1DGroup) presets1DGroup.style.display = isBox ? 'none' : '';
        if (bendEditorEl) bendEditorEl.style.display = isBox ? 'none' : '';
        if (treeEditorEl) treeEditorEl.style.display = isBox ? '' : 'none';

        if (isBox) {
            KB.ui.treeEditor.ensureTree();
            KB.ui.treeEditor.render();
        } else {
            KB.ui.editor.render();
        }

        if (KB.simulation && KB.simulation.controller) {
            KB.simulation.controller.showFinishedPart(true);
        }
        S.resetViewOnSwitch = true;
        if (!skipRedraw) redraw();
    }

    // ===== 3D-слой (30-three) =====
    function getThreeContext() {
        return {
            getBendLength: getBendLength,
            getThickness: getThickness,
            getDieV: function () {
                var select = document.getElementById('resDieSelect');
                return parseInt(select && select.value, 10) || 16;
            },
            focusSegmentInEditor: function (idx) {
                KB.ui.editor.focusSegment(idx);
            },
            selectBendInEditor: function (idx) {
                if (S.mode === 'box') KB.ui.treeEditor.selectBend(idx);
                else KB.ui.editor.selectBend(idx, true);
            },
            onSelectFaceFrom3D: function (faceId) {
                if (S.mode === 'box') KB.ui.treeEditor.selectFace(faceId);
            },
            onAddFlangeFrom3D: function (faceId, side) {
                if (S.mode === 'box') KB.ui.treeEditor.addFlangeAt(faceId, side);
            },
            calculateGeometry: calculateGeometry,
            updateBendEditor: function () {
                if (S.mode === 'box') KB.ui.treeEditor.render();
                else KB.ui.editor.render();
            },
            redraw: redraw
        };
    }

    function ensureThree() {
        if (!KB.three.isReady()) KB.three.init(getThreeContext());
    }

    function build3DSheet(geom, dims, customAnglesMap, alignBendIdx, turnPart) {
        ensureThree();
        return KB.three.buildSheet(geom, dims, customAnglesMap || null, alignBendIdx === undefined ? -1 : alignBendIdx, !!turnPart);
    }

    var foldAnimId = null;

    function syncFoldUI() {
        var pct = Math.round((S.foldFactor !== undefined ? S.foldFactor : 1) * 100);
        var sl = document.getElementById('foldProgressSlider');
        var lbl = document.getElementById('foldProgressLabel');
        if (sl && parseInt(sl.value, 10) !== pct) sl.value = pct;
        if (lbl) lbl.textContent = pct + '%';
        var bentBtn = document.getElementById('bentViewBtn');
        var flatBtn = document.getElementById('flatViewBtn');
        if (bentBtn) bentBtn.classList.toggle('active', pct > 5);
        if (flatBtn) flatBtn.classList.toggle('active', pct <= 5);
    }

    function renderFoldFrameOnly() {
        var geom = calculateGeometry();
        var dims = getProfileDims();
        if (!geom || !dims) return;
        var flatPattern = (S.mode === 'box' && S.sheetTree)
            ? KB.model.flatPattern.computeFlatPattern(S.sheetTree, geom)
            : null;
        var totalLen = flatPattern ? flatPattern.bbox.width : computeFlatLength(geom, dims);
        drawBent(geom, dims, flatPattern, totalLen);
    }

    function animateFoldTo(targetFactor, switchCamera) {
        if (foldAnimId) {
            cancelAnimationFrame(foldAnimId);
            foldAnimId = null;
        }
        // Если запущена симуляция гибки — переходим к готовой детали перед разгибанием
        if (S.simCurrentStep >= 0 && KB.simulation && KB.simulation.controller) {
            KB.simulation.controller.showFinishedPart(true);
        }
        var startFactor = (S.foldFactor !== undefined) ? S.foldFactor : 1.0;
        var startTime = performance.now();
        var duration = 1100;

        if (Math.abs(targetFactor - startFactor) < 0.01) {
            S.foldFactor = targetFactor;
            S.currentView = targetFactor <= 0.01 ? 'flat' : 'bent';
            syncFoldUI();
            renderFoldFrameOnly();
            if (switchCamera && KB.three.isReady()) {
                if (targetFactor <= 0.01) KB.three.topView(650);
                else KB.three.fitView(true, 650);
            }
            return;
        }

        // Запускаем плавное движение камеры синхронно с началом сгибания/разгибания (без рывка в конце!)
        if (switchCamera && KB.three.isReady()) {
            if (targetFactor <= 0.01) KB.three.topView(duration);
            else KB.three.fitView(true, duration);
        }

        function step(now) {
            var t = Math.min(1, (now - startTime) / duration);
            // Плавная синусоидальная кривая (мягкий старт и мягкая остановка без рывков)
            var ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
            S.foldFactor = startFactor + (targetFactor - startFactor) * ease;
            S.currentView = S.foldFactor <= 0.01 ? 'flat' : 'bent';
            syncFoldUI();
            renderFoldFrameOnly();
            if (t < 1) {
                foldAnimId = requestAnimationFrame(step);
            } else {
                foldAnimId = null;
                S.foldFactor = targetFactor;
                S.currentView = targetFactor <= 0.01 ? 'flat' : 'bent';
                syncFoldUI();
                renderFoldFrameOnly();
            }
        }
        foldAnimId = requestAnimationFrame(step);
    }

    function drawBent(geom, dims, flatPattern, totalLen) {
        if (!KB.three.isReady()) KB.three.init(getThreeContext());
        svg.style.display = 'none';
        KB.three.showCanvas();
        KB.three.start();

        var foldFactor = (S.foldFactor !== undefined) ? S.foldFactor : 1.0;

        if (S.simCurrentStep >= 0 && KB.simulation) {
            KB.simulation.controller.renderStep();
            return;
        }

        // 1. Полная 3D-развёртка (0%) — точный лазерный контур DXF с вырезами, осями гибов и размерами
        if (foldFactor <= 0.005) {
            if (S.mode === 'box' && flatPattern) {
                KB.three.buildFlatTree3D(flatPattern, geom);
            } else {
                KB.three.buildFlatProfile3D(geom, dims, totalLen || computeFlatLength(geom, dims), getBendLength());
            }
            return;
        }

        // 2. Промежуточный угол сгиба (анимация разгибания или ручной слайдер 1..99%)
        if (foldFactor < 0.995) {
            var customMap = {};
            for (var bi = 0; bi < geom.bends.length; bi++) {
                customMap[bi] = (geom.bends[bi] ? geom.bends[bi].bendAngleDeg : 90) * foldFactor;
            }
            if (S.mode === 'box' && S.sheetTree) {
                KB.three.buildSheetTree(S.sheetTree, geom, customMap, -1, false);
                KB.three.updatePunchAndDieTree(-1, 0, null, false);
            } else {
                build3DSheet(geom, dims, customMap, -1, false);
                KB.three.updatePunchAndDie(-1, 0, false);
            }
            var badge = document.getElementById('collisionBadge');
            if (badge) badge.classList.remove('show', 'withdrawal');
            return;
        }

        // 3. Полностью согнутая 3D-деталь (100%)
        if (S.mode === 'box' && S.sheetTree) {
            var treeBends = KB.model.tree.listBends(S.sheetTree);
            var alignB = S.punchEnabled ? ((S.selectedBendIdx >= 0 && S.selectedBendIdx < treeBends.length) ? S.selectedBendIdx : 0) : -1;
            KB.three.buildSheetTree(S.sheetTree, geom, null, alignB, S.partTurned);
            KB.three.updatePunchAndDieTree(alignB, 0, null, S.partTurned);
            KB.three.checkTreeCollisionView(geom, 0);
        } else {
            var alignBend = S.punchEnabled ? ((S.selectedBendIdx >= 0 && S.selectedBendIdx < dims.bends.length) ? S.selectedBendIdx : 0) : -1;
            build3DSheet(geom, dims, null, alignBend, S.partTurned);
            ensureThree();
            KB.three.updatePunch();
            KB.three.checkCollision();
        }
    }

    function exportToDXF() {
        var geom = calculateGeometry();
        var dims = getProfileDims();
        var dxf = null;
        var fileName = 'kbend_flat.dxf';

        if (S.mode === 'box' && S.sheetTree) {
            var fp = KB.model.flatPattern.computeFlatPattern(S.sheetTree, geom);
            dxf = KB.export.dxf.buildTree(fp);
            if (fp && fp.bbox) {
                fileName = 'kbend_box_' + fp.bbox.width.toFixed(1) + 'x' + fp.bbox.height.toFixed(1) + '.dxf';
            }
        } else {
            var totalLen = computeFlatLength(geom, dims);
            if (!geom || totalLen <= 0) { alert('Нет данных для экспорта!'); return; }
            var L_mm = getBendLength();
            dxf = KB.export.dxf.build(geom, dims, totalLen, L_mm);
            fileName = 'kbend_flat_' + totalLen.toFixed(1) + 'x' + L_mm + '.dxf';
        }

        if (!dxf) { alert('Нет данных для экспорта!'); return; }

        var blob = new Blob([dxf], { type: 'application/dxf' });
        var link = document.createElement('a');
        var url = URL.createObjectURL(blob);
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    function collectTechCardData() {
        var geom = calculateGeometry();
        var dims = getProfileDims();
        if (!geom || !dims || dims.segments.length === 0) return null;

        var solveResult = KB.simulation.solve(geom, dims);
        var profileName = document.getElementById('profileName').value.trim() || (S.mode === 'box' ? 'Коробочка' : 'Без названия');
        var materialName = (materialData[geom.matKey] && materialData[geom.matKey].name) || geom.matKey;
        var forceValue = ((document.getElementById('resForce') && document.getElementById('resForce').textContent) || '—').trim();
        var warningsText = ((document.getElementById('warningBox') && document.getElementById('warningBox').innerText) || '').trim();
        var warnings = warningsText ? warningsText.split(/\n| · /).map(function (x) { return x.trim(); }).filter(Boolean) : [];

        var flatPattern = (S.mode === 'box' && S.sheetTree)
            ? KB.model.flatPattern.computeFlatPattern(S.sheetTree, geom)
            : null;
        var maxEdgeLen = getBendLength();
        if (S.mode === 'box' && dims.bends.length > 0) {
            maxEdgeLen = Math.max.apply(null, dims.bends.map(function (b) { return b.edgeLength || 0; }));
        }

        var punchPlan1D = (S.mode !== 'box' && KB.solver && KB.solver.punchSegments)
            ? KB.solver.punchSegments.selectPunchSegments(maxEdgeLen, null)
            : null;

        return {
            mode: S.mode,
            geom: geom,
            dims: dims,
            flatPattern: flatPattern,
            punchPlan1D: punchPlan1D,
            totalLen: flatPattern ? flatPattern.bbox.width : computeFlatLength(geom, dims),
            solveResult: solveResult,
            profileName: profileName,
            materialName: materialName,
            forceValue: forceValue,
            bendLength: maxEdgeLen,
            warnings: warnings,
            manualPunch: S.manualPunch
        };
    }

    function scheduleRedraw(deferSolver) {
        if (deferSolver) redrawDeferSolver = true;
        if (redrawScheduled) return;
        redrawScheduled = true;
        requestAnimationFrame(function () {
            redrawScheduled = false;
            var defer = redrawDeferSolver;
            redrawDeferSolver = false;
            redraw(defer);
        });
    }

    function redraw(deferSolver) {
        var geom = calculateGeometry();
        var dims = getProfileDims();
        var flatPattern = (S.mode === 'box' && S.sheetTree && geom)
            ? KB.model.flatPattern.computeFlatPattern(S.sheetTree, geom)
            : null;
        var totalLen = flatPattern ? flatPattern.bbox.width : computeFlatLength(geom, dims);
        var totalBD = geom ? geom.bends.reduce(function (s, b) { return s + b.BD; }, 0) : 0;

        var forceTon = 0;
        var forceKN = 0;
        var forcePerMeter = 0;
        if (geom && (totalLen > 0 || flatPattern)) {
            var Rm = materialData[geom.matKey].Rm;
            if (S.mode === 'box' && dims.bends.length > 0) {
                for (var bi = 0; bi < dims.bends.length; bi++) {
                    var b = dims.bends[bi];
                    var edgeL = Math.max(10, b.edgeLength || 100);
                    var factor = getAngleForceFactor(b.angle);
                    var fN = (1.3 * Rm * edgeL * geom.S * geom.S) / geom.V * factor;
                    var fKN = fN / 1000;
                    var fPerM = fKN / (edgeL / 1000);
                    if (fKN > forceKN) forceKN = fKN;
                    if (fPerM > forcePerMeter) forcePerMeter = fPerM;
                }
                forceTon = forceKN / 9.80665;
            } else {
                var L_mm = getBendLength();
                var extAngles = getExternalAngles();
                var maxFactor = extAngles.length > 0 ? Math.max.apply(null, extAngles.map(getAngleForceFactor)) : 1;
                var forceN = (1.3 * Rm * L_mm * geom.S * geom.S) / geom.V * maxFactor;
                forceKN = forceN / 1000;
                forceTon = forceKN / 9.80665;
                forcePerMeter = forceKN / (L_mm / 1000);
            }
        }

        var messages = validate(geom, dims, forceKN, forceTon, forcePerMeter, flatPattern);
        KB.ui.results.render(geom, dims, totalLen, totalBD, forceTon, messages, flatPattern, getBendLength());
        KB.simulation.updateSolver(geom, dims, !!deferSolver);

        var needFit = S.resetViewOnSwitch || !S.firstDrawDone;
        syncFoldUI();
        drawBent(geom, dims, flatPattern, totalLen);

        if (needFit) {
            ensureThree();
            if (S.foldFactor <= 0.005) KB.three.topView();
            else if (S.mode === 'box' || S.firstDrawDone) KB.three.fitView();
            else KB.three.sideView();
            S.firstDrawDone = true;
            S.resetViewOnSwitch = false;
        }
    }

    function resetManualDie() {
        S.manualDie = null;
    }

    function bindGlobalEvents() {
        var btnProfile = document.getElementById('modeProfileBtn');
        var btnBox = document.getElementById('modeBoxBtn');
        if (btnProfile) btnProfile.addEventListener('click', function () { setMode('profile'); });
        if (btnBox) btnBox.addEventListener('click', function () { setMode('box'); });

        document.getElementById('warningBox').addEventListener('click', function (e) {
            if (e.target.classList.contains('fix-link')) {
                var field = e.target.dataset.field;
                var value = parseFloat(e.target.dataset.value);
                if (field && !isNaN(value) && field.indexOf('seg_') === 0) {
                    var idx = parseInt(field.split('_')[1], 10);
                    if (!isNaN(idx) && S.segments[idx]) {
                        S.segments[idx].length = value;
                        var inp = document.getElementById(field);
                        var slider = document.getElementById(field + 'Slider');
                        if (inp) {
                            inp.value = Math.round(value);
                            if (slider) slider.value = value;
                        }
                        redraw();
                    }
                } else if (field && !isNaN(value) && field.indexOf('bendLen_') === 0 && S.sheetTree) {
                    var bendId = field.slice('bendLen_'.length);
                    KB.model.tree.updateBend(S.sheetTree, bendId, { flangeLength: Math.ceil(value) });
                    KB.ui.treeEditor.render();
                    redraw();
                }
            }
        });

        document.querySelectorAll('#thicknessPresets .preset-btn').forEach(function (b) {
            b.addEventListener('click', function () {
                var v = parseFloat(b.dataset.thickness);
                document.getElementById('thickness').value = v;
                document.getElementById('thicknessSlider').value = v;
                resetManualDie();
                redraw();
            });
        });

        document.querySelectorAll('#materialPresets .mat-btn').forEach(function (b) {
            b.addEventListener('click', function () {
                document.querySelectorAll('#materialPresets .mat-btn').forEach(function (x) { x.classList.remove('active-preset'); });
                b.classList.add('active-preset');
                document.getElementById('material').value = b.dataset.material;
                resetManualDie();
                redraw();
            });
        });

        document.querySelectorAll('#profilePresets .preset-btn').forEach(function (b) {
            b.addEventListener('click', function () { KB.ui.editor.applyPreset(b.dataset.preset); });
        });

        document.getElementById('flatViewBtn').addEventListener('click', function () {
            animateFoldTo(0.0, true);
        });
        document.getElementById('bentViewBtn').addEventListener('click', function () {
            animateFoldTo(1.0, true);
        });
        var foldSlider = document.getElementById('foldProgressSlider');
        if (foldSlider) {
            foldSlider.addEventListener('input', function () {
                if (foldAnimId) { cancelAnimationFrame(foldAnimId); foldAnimId = null; }
                if (S.simCurrentStep >= 0 && KB.simulation && KB.simulation.controller) {
                    KB.simulation.controller.showFinishedPart(true);
                }
                S.foldFactor = Math.max(0, Math.min(1, (parseFloat(foldSlider.value) || 0) / 100));
                S.currentView = S.foldFactor <= 0.01 ? 'flat' : 'bent';
                syncFoldUI();
                renderFoldFrameOnly();
            });
        }

        document.getElementById('thickness').addEventListener('input', function () {
            var raw = document.getElementById('thickness').value;
            var v = parseFloat(raw);
            if (!isNaN(v)) {
                document.getElementById('thicknessSlider').value = Math.min(7, Math.max(0.5, v));
            }
            resetManualDie();
            scheduleRedraw(true);
        });
        document.getElementById('thickness').addEventListener('change', function () {
            var v = parseFloat(document.getElementById('thickness').value);
            if (isNaN(v) || v < 0.5) v = 0.5;
            if (v > 7) v = 7;
            document.getElementById('thickness').value = v;
            document.getElementById('thicknessSlider').value = v;
            resetManualDie();
            scheduleRedraw(false);
        });
        document.getElementById('thicknessSlider').addEventListener('input', function () {
            document.getElementById('thickness').value = parseFloat(document.getElementById('thicknessSlider').value).toFixed(1);
            resetManualDie();
            scheduleRedraw(true);
        });

        document.getElementById('bendLength').addEventListener('input', function () {
            var raw = document.getElementById('bendLength').value;
            var v = parseFloat(raw);
            if (!isNaN(v)) {
                document.getElementById('bendLengthSlider').value = Math.min(4150, Math.max(10, v));
            }
            scheduleRedraw(false);
        });
        document.getElementById('bendLength').addEventListener('change', function () {
            var v = parseFloat(document.getElementById('bendLength').value);
            if (isNaN(v) || v < 10) v = 10;
            if (v > 4150) v = 4150;
            document.getElementById('bendLength').value = v;
            document.getElementById('bendLengthSlider').value = v;
            scheduleRedraw(false);
        });
        document.getElementById('bendLengthSlider').addEventListener('input', function () {
            document.getElementById('bendLength').value = document.getElementById('bendLengthSlider').value;
            scheduleRedraw(false);
        });
        document.getElementById('material').addEventListener('change', function () {
            resetManualDie();
            redraw();
        });
        document.getElementById('resDieSelect').addEventListener('change', function (e) {
            S.manualDie = parseInt(e.target.value, 10);
            redraw();
        });
        document.getElementById('resPunchSelect').addEventListener('change', function (e) {
            S.manualPunch = e.target.value;
            redraw();
        });
        document.getElementById('btnExportDxf').addEventListener('click', exportToDXF);

        document.addEventListener('keydown', function (e) {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
            if ((e.key === 'd' || e.key === 'D' || e.key === ' ') && S.selectedBendIdx >= 0) {
                if (S.mode === 'box' && S.sheetTree) {
                    e.preventDefault();
                    KB.model.tree.flipBend(S.sheetTree, S.selectedBendIdx);
                    KB.ui.treeEditor.render();
                    redraw();
                } else if (S.selectedBendIdx < S.bends.length) {
                    e.preventDefault();
                    S.bends[S.selectedBendIdx].direction *= -1;
                    KB.ui.editor.render();
                    redraw();
                }
            }
            if (e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                document.getElementById('viewPunchBtn').click();
            }
            if ((e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') && S.punchEnabled) {
                e.preventDefault();
                document.getElementById('viewPunchFlipBtn').click();
            }
        });

        document.getElementById('viewReset').addEventListener('click', function () {
            if (!KB.three.isReady()) return;
            KB.three.resetView();
        });
        document.getElementById('viewSide').addEventListener('click', function () {
            if (!KB.three.isReady()) return;
            KB.three.sideView();
        });
        document.getElementById('viewTop').addEventListener('click', function () {
            if (!KB.three.isReady()) return;
            KB.three.topView();
        });

        document.getElementById('viewPunchBtn').addEventListener('click', function () {
            S.punchEnabled = !S.punchEnabled;
            var btn = document.getElementById('viewPunchBtn');
            btn.classList.toggle('active', S.punchEnabled);
            if (S.currentView === 'bent') redraw();
        });

        document.getElementById('viewPunchFlipBtn').addEventListener('click', function () {
            if (S.simCurrentStep >= 0) return;
            S.partTurned = !S.partTurned;
            var turnBtn = document.getElementById('viewPunchFlipBtn');
            turnBtn.classList.toggle('active', S.partTurned);
            if (S.currentView === 'bent') redraw();
        });

        document.getElementById('viewLabelsBtn').addEventListener('click', function () {
            S.showLabels = !S.showLabels;
            var btn = document.getElementById('viewLabelsBtn');
            btn.classList.toggle('active', S.showLabels);
            redraw();
        });

        document.getElementById('viewHelp').addEventListener('click', function () {
            var overlay = document.getElementById('helpOverlay');
            overlay.classList.toggle('show');
            document.getElementById('viewHelp').classList.toggle('active');
        });
        document.getElementById('closeHelpBtn').addEventListener('click', function () {
            document.getElementById('helpOverlay').classList.remove('show');
            document.getElementById('viewHelp').classList.remove('active');
        });
    }

    function init() {
        KB.ui.editor.init({
            scheduleRedraw: function (defer) { scheduleRedraw(!!defer); },
            redraw: redraw,
            showFinishedPart: function (skipRender) {
                if (KB.simulation) KB.simulation.controller.showFinishedPart(skipRender);
            },
            convertTo3D: function () {
                var converted = KB.model.tree.fromLinearProfile(S.segments, S.bends, getBendLength());
                if (!converted) return;
                S.sheetTree = converted;
                S.activePreset3D = '';
                S.selectedFaceId = 'root';
                setMode('box');
            }
        });
        KB.ui.treeEditor.init({
            scheduleRedraw: function () { scheduleRedraw(true); },
            redraw: redraw,
            showFinishedPart: function (skipRender) {
                if (KB.simulation) KB.simulation.controller.showFinishedPart(skipRender);
            }
        });
        KB.ui.flatView.init({
            getBendLength: getBendLength,
            onSelectBend: function (idx) {
                if (S.mode === 'box') KB.ui.treeEditor.selectBend(idx);
                else KB.ui.editor.selectBend(idx, false);
            }
        });
        KB.ui.profiles.init({
            getMaterialKey: getMaterialKey,
            getThickness: getThickness,
            getBendLength: getBendLength,
            setMode: setMode,
            onApplied: function () {
                if (S.mode === 'box') KB.ui.treeEditor.render();
                else KB.ui.editor.render();
                redraw();
            }
        });
        KB.simulation.init({
            getGeometry: calculateGeometry,
            getDims: getProfileDims,
            ensureThree: ensureThree
        });
        KB.ui.techCard.init(collectTechCardData);

        bindGlobalEvents();
        KB.ui.editor.render();
        redraw();
    }

    init();
})(window.KB = window.KB || {});
