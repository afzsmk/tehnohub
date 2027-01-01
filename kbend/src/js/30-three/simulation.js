/* 30-three: интерактивный плеер симуляции гибки (1D-профиль + 3D-дерево коробочки). */
(function (KB) {
    "use strict";

    var S = KB.state;
    var getGeometry = null;
    var getDims = null;
    var ensureThree = null;
    var solverDebounceTimer = null;

    function solveBendSequence(geom, dims) {
        if (S.mode === 'box' && S.sheetTree) {
            return KB.solver.solveTree(S.sheetTree, geom, { manualPunch: S.manualPunch });
        }
        return KB.solver.solve(geom, dims, { manualPunch: S.manualPunch });
    }

    function solverSignature(geom, dims) {
        if (S.mode === 'box' && S.sheetTree) {
            return 'box|' + geom.method+'|'+S.manualPunch + '|' + geom.matKey + '|' + geom.S + '|' + geom.V + '|' + JSON.stringify(S.sheetTree);
        }
        var parts = ['profile',geom.method, S.manualPunch, geom.matKey, geom.S, geom.V];
        for (var i = 0; i < dims.bends.length; i++) {
            parts.push(dims.bends[i].angle + '/' + dims.bends[i].direction);
        }
        for (var j = 0; j < dims.segments.length; j++) {
            parts.push(dims.segments[j].length);
        }
        return parts.join(',');
    }

    function applySolverResultToUI(res) {
        S.simObservedCollisionStep = S.simCurrentStep;
        S.simObservedHardCollision = '';
        S.simSequence = res ? res.sequence : [];
        if(KB.workbench) KB.workbench.queueRefresh();

        var dot = document.getElementById('simDot');
        var statusText = document.getElementById('simStatusText');
        if (dot && statusText && res) {
            dot.className = 'status-dot ' + (res.isFeasible ? 'status-ok' : 'status-error');
            statusText.textContent = res.message;
        }

        var pSel = document.getElementById('resPunchSelect');
        if (pSel) {
            if (S.manualPunch && S.manualPunch !== 'auto') {
                pSel.value = S.manualPunch;
                pSel.options[0].textContent = 'Авто';
            } else {
                pSel.value = 'auto';
                var chosenP = 'Гусёк';
                if (res && res.sequence && res.sequence.length > 0) {
                    var allAcute = res.sequence.every(function (s) { return s.punchType === 'acute'; });
                    var allGoose = res.sequence.every(function (s) { return s.punchType === 'gooseneck'; });
                    chosenP = allAcute ? 'Прямой' : (allGoose ? 'Гусёк' : 'Смеш.');
                }
                pSel.options[0].textContent = 'Авто (' + chosenP + ')';
            }
        }

        if (S.mode === 'box' && KB.ui && KB.ui.treeEditor && typeof KB.ui.treeEditor.syncBadges === 'function') {
            KB.ui.treeEditor.syncBadges();
        }
    }

    function updateSolver(geom, dims, deferAsync) {
        if (!geom || !dims) return null;

        var signature = solverSignature(geom, dims);
        if (S.simSolverResult && signature === S.simSolverSignature) {
            applySolverResultToUI(S.simSolverResult);
            return S.simSolverResult;
        }

        // При быстром перетаскивании ползунков в 3D-режиме откладываем решатель на 120 мс,
        // чтобы 3D-модель и развёртка обновлялись на 60 FPS без фризов.
        if (deferAsync && (S.mode === 'box' || (dims && dims.bends && dims.bends.length >= 4))) {
            var dot = document.getElementById('simDot');
            var statusText = document.getElementById('simStatusText');
            if (dot && statusText) {
                dot.className = 'status-dot status-calc';
                statusText.textContent = 'Расчёт последовательности...';
            }
            S.simSolverPending = true;
            if (solverDebounceTimer) clearTimeout(solverDebounceTimer);
            solverDebounceTimer = setTimeout(function () {
                solverDebounceTimer = null;
                var latestGeom = getGeometry ? getGeometry() : geom;
                var latestDims = getDims ? getDims() : dims;
                if (!latestGeom || !latestDims) return;
                S.simSolverResult = solveBendSequence(latestGeom, latestDims);
                S.simSolverSignature = solverSignature(latestGeom, latestDims);
                S.simSolverPending = false;
                applySolverResultToUI(S.simSolverResult);
                controller.updateUI();
            }, 120);
            return S.simSolverResult;
        }

        if (solverDebounceTimer) {
            clearTimeout(solverDebounceTimer);
            solverDebounceTimer = null;
        }
        S.simSolverResult = solveBendSequence(geom, dims);
        S.simSolverSignature = signature;
        S.simSolverPending = false;
        applySolverResultToUI(S.simSolverResult);
        return S.simSolverResult;
    }

    var controller = {
        isPlaying: false,
        currentStepIdx: -1,
        progress: 1.0,
        pauseTimer: 0,
        stepDuration: 2.4,
        pauseDuration: 0.7,
        speedMultiplier: 1.0,
        isUserScrubbing: false,
        currentPhaseText: '',

        init: function () {
            var playBtn = document.getElementById('simPlayBtn');
            var prevBtn = document.getElementById('simPrevBtn');
            var nextBtn = document.getElementById('simNextBtn');
            var resetBtn = document.getElementById('simResetBtn');
            var doneBtn = document.getElementById('simDoneBtn');
            var scrubber = document.getElementById('simScrubber');
            var speedGroup = document.getElementById('simSpeedGroup');
            var simBar = document.getElementById('simBar');
            var self = this;

            if (simBar) {
                ['pointerdown', 'mousedown', 'touchstart'].forEach(function (evt) {
                    simBar.addEventListener(evt, function (e) { e.stopPropagation(); });
                });
            }

            if (playBtn) playBtn.addEventListener('click', function () { self.togglePlay(); });
            if (prevBtn) prevBtn.addEventListener('click', function () { self.stepBackward(); });
            if (nextBtn) nextBtn.addEventListener('click', function () { self.stepForward(); });
            if (resetBtn) resetBtn.addEventListener('click', function () { self.reset(); });
            if (doneBtn) doneBtn.addEventListener('click', function () { self.showFinishedPart(); });

            if (scrubber) {
                scrubber.addEventListener('pointerdown', function () {
                    self.isUserScrubbing = true;
                    self.pause();
                    if (self.currentStepIdx === -1) self.currentStepIdx = 0;
                });
                window.addEventListener('pointerup', function () {
                    self.isUserScrubbing = false;
                });

                scrubber.addEventListener('input', function (e) {
                    self.pause();
                    if (self.currentStepIdx === -1) self.currentStepIdx = 0;
                    self.progress = Math.max(0, Math.min(1, parseFloat(e.target.value) / 100));
                    self.renderStep();
                    self.updateUI();
                });
            }

            if (speedGroup) {
                speedGroup.querySelectorAll('.sim-speed-btn').forEach(function (btn) {
                    btn.addEventListener('click', function () {
                        var spd = parseFloat(btn.getAttribute('data-speed')) || 1.0;
                        self.speedMultiplier = spd;
                        speedGroup.querySelectorAll('.sim-speed-btn').forEach(function (b) {
                            b.classList.remove('active');
                        });
                        btn.classList.add('active');
                    });
                });
            }
        },

        togglePlay: function () {
            if (!S.simSolverResult || !S.simSolverResult.sequence || S.simSolverResult.sequence.length === 0) return;
            if (this.isPlaying) this.pause();
            else this.play();
        },

        play: function () {
            if (!S.simSolverResult || !S.simSolverResult.sequence || S.simSolverResult.sequence.length === 0) return;
            if (this.currentStepIdx === -1 || this.currentStepIdx >= S.simSolverResult.sequence.length) {
                this.currentStepIdx = 0;
                this.progress = 0.0;
            }
            this.pauseTimer = 0;
            this.isPlaying = true;
            if (KB.three.isReady()) {
                if (S.mode === 'box') KB.three.fitView();
                else KB.three.sideView();
            }
            this.updateUI();
        },

        pause: function () {
            this.isPlaying = false;
            this.updateUI();
        },

        reset: function () {
            this.pause();
            this.pauseTimer = 0;
            this.currentStepIdx = 0;
            this.progress = 0.0;
            S.simCurrentStep = 0;
            S.simProgress = 0.0;
            this.renderStep();
            this.updateUI();
        },

        showFinishedPart: function (skipRender) {
            this.pause();
            this.pauseTimer = 0;
            this.currentStepIdx = -1;
            this.progress = 1.0;
            S.simCurrentStep = -1;
            S.simProgress = 1.0;
            if (!skipRender) this.renderStep();
            this.updateUI();
        },

        stepForward: function () {
            this.pause();
            this.pauseTimer = 0;
            if (!S.simSolverResult || !S.simSolverResult.sequence || S.simSolverResult.sequence.length === 0) return;
            if (this.currentStepIdx === -1) {
                this.currentStepIdx = 0;
                this.progress = 0.0;
            } else if (this.progress < 0.98) {
                this.progress = 1.0;
            } else if (this.currentStepIdx < S.simSolverResult.sequence.length - 1) {
                this.currentStepIdx++;
                this.progress = 0.0;
            } else {
                if(KB.workbench.atFailure())return;
                this.currentStepIdx = -1;
                this.progress = 1.0;
            }
            this.renderStep();
            this.updateUI();
        },

        stepBackward: function () {
            this.pause();
            this.pauseTimer = 0;
            if (!S.simSolverResult || !S.simSolverResult.sequence || S.simSolverResult.sequence.length === 0) return;
            if (this.currentStepIdx === -1) {
                this.currentStepIdx = S.simSolverResult.sequence.length - 1;
                this.progress = 1.0;
            } else if (this.progress > 0.05) {
                this.progress = 0.0;
            } else if (this.currentStepIdx > 0) {
                this.currentStepIdx--;
                this.progress = 1.0;
            } else {
                this.progress = 0.0;
            }
            this.renderStep();
            this.updateUI();
        },

        tick: function (dt) {
            dt = dt === undefined ? 0.016 : dt;
            if (!this.isPlaying) return;
            if (!S.simSolverResult || !S.simSolverResult.sequence || S.simSolverResult.sequence.length === 0) {
                this.pause();
                return;
            }

            if (this.pauseTimer > 0) {
                this.pauseTimer -= dt * this.speedMultiplier;
                if (this.pauseTimer <= 0) {
                    this.pauseTimer = 0;
                    if (this.currentStepIdx < S.simSolverResult.sequence.length - 1) {
                        this.currentStepIdx++;
                        this.progress = 0.0;
                        this.renderStep();
                        this.updateUI();
                    } else {
                        this.pause();
                        if(KB.workbench.atFailure())return;
                        this.currentStepIdx = -1;
                        this.progress = 1.0;
                        this.renderStep();
                        this.updateUI();
                    }
                }
                return;
            }

            var dProgress = (dt / this.stepDuration) * this.speedMultiplier;
            this.progress += dProgress;

            if (this.progress >= 1.0) {
                this.progress = 1.0;
                this.renderStep();
                this.updateUI();
                this.pauseTimer = this.pauseDuration;
            } else {
                this.renderStep();
                this.updateUI();
            }
        },

        renderStep: function () {
            var geom = getGeometry ? getGeometry() : null;
            var dims = getDims ? getDims() : null;
            if (!geom || !dims) return;
            if (ensureThree) ensureThree();

            S.simCurrentStep = this.currentStepIdx;
            S.simProgress = this.progress;

            if (this.currentStepIdx === -1) {
                S.simBendFrac = 1.0;
                S.simPhaseType = 'finished';
                if (S.mode === 'box' && S.sheetTree) {
                    var treeBends = KB.model.tree.listBends(S.sheetTree);
                    var alignB = S.punchEnabled ? ((S.selectedBendIdx >= 0 && S.selectedBendIdx < treeBends.length) ? S.selectedBendIdx : 0) : -1;
                    KB.three.buildSheetTree(S.sheetTree, geom, null, alignB, S.partTurned);
                    KB.three.updatePunchAndDieTree(alignB, 0, null, S.partTurned);
                    KB.three.checkTreeCollisionView(geom, 0);
                } else {
                    var alignBend = S.punchEnabled ? ((S.selectedBendIdx >= 0 && S.selectedBendIdx < dims.bends.length) ? S.selectedBendIdx : 0) : -1;
                    KB.three.buildSheet(geom, dims, null, alignBend, S.partTurned);
                    KB.three.updatePunch();
                    KB.three.checkCollision();
                }
                return;
            }

            var seq = S.simSolverResult && S.simSolverResult.sequence;
            if (!seq || seq.length === 0) return;
            if (this.currentStepIdx >= seq.length) this.currentStepIdx = seq.length - 1;

            var currentStepInfo = seq[this.currentStepIdx];
            if (!currentStepInfo) return;

            var curBIdx = (currentStepInfo.bendIdx !== undefined) ? currentStepInfo.bendIdx : currentStepInfo.bendIndex;
            var targetAngleDeg = geom.bends[curBIdx] ? geom.bends[curBIdx].bendAngleDeg : 90;
            var p = Math.max(0, Math.min(1, this.progress));

            var punchOffset = 0;
            var bendFrac = 0.0;
            var phaseText = '';

            if (p < 0.25) {
                var approachFrac = p / 0.25;
                punchOffset = (1.0 - approachFrac) * 35.0;
                bendFrac = 0.0;
                phaseText = 'Подвод пуансона';
            } else if (p < 0.75) {
                var bendProgress = (p - 0.25) / 0.50;
                punchOffset = 0.0;
                bendFrac = bendProgress;
                var formedDeg = Math.round(bendProgress * targetAngleDeg);
                phaseText = 'Гибка: ' + formedDeg + '° / ' + Math.round(targetAngleDeg) + '°';
            } else {
                var withdrawFrac = (p - 0.75) / 0.25;
                punchOffset = withdrawFrac * 35.0;
                bendFrac = 1.0;
                phaseText = 'Отвод пуансона';
            }

            if (S.mode === 'box' && currentStepInfo.punchPlan && currentStepInfo.punchPlan.ok) {
                phaseText += ' · Секции: ' + currentStepInfo.punchPlan.label;
            }

            S.simBendFrac = bendFrac;
            this.currentPhaseText = phaseText;
            S.simPhaseType = p < 0.25 ? 'approach' : (p < 0.75 ? 'bend' : 'withdraw');
            S.partTurned = !!currentStepInfo.partTurned;

            var customAngles = {};
            for (var s = 0; s < this.currentStepIdx; s++) {
                var prevB = (seq[s].bendIdx !== undefined) ? seq[s].bendIdx : seq[s].bendIndex;
                customAngles[prevB] = geom.bends[prevB] ? geom.bends[prevB].bendAngleDeg : 90;
            }
            customAngles[curBIdx] = targetAngleDeg * bendFrac;
            for (var b = 0; b < geom.bends.length; b++) {
                if (customAngles[b] === undefined) customAngles[b] = 0;
            }

            if (S.mode === 'box' && S.sheetTree) {
                KB.three.buildSheetTree(S.sheetTree, geom, customAngles, curBIdx, currentStepInfo.partTurned);
                KB.three.updatePunchAndDieTree(curBIdx, punchOffset, currentStepInfo.punchPlan, currentStepInfo.partTurned);
                KB.three.checkTreeCollisionView(geom, punchOffset);
            } else {
                KB.three.buildSheet(geom, dims, customAngles, curBIdx, currentStepInfo.partTurned);
                KB.three.updatePunchAndDie(curBIdx, punchOffset, currentStepInfo.partTurned);
                KB.three.checkCollision();
            }
        },

        updateUI: function () {
            if (KB.workbench) KB.workbench.markStep(this.currentStepIdx);
            var stepText = document.getElementById('simStepText');
            var playLabel = document.getElementById('simPlayLabel');
            var playIcon = document.getElementById('simPlayIcon');
            var phaseEl = document.getElementById('simPhaseText');
            var scrubber = document.getElementById('simScrubber');
            var doneBtn = document.getElementById('simDoneBtn');

            if (doneBtn) doneBtn.classList.toggle('active', this.currentStepIdx === -1);

            if (stepText) {
                if (this.currentStepIdx === -1) {
                    stepText.textContent = 'Готовая';
                } else if (S.simSolverResult && S.simSolverResult.sequence) {
                    var seq = S.simSolverResult.sequence;
                    var cur = seq[this.currentStepIdx];
                    if (cur) {
                        var bIdx = (cur.bendIdx !== undefined) ? cur.bendIdx : cur.bendIndex;
                        var flipIcon = cur.turnBeforeStep ? ' ↻ поворот' : '';
                        var name = (S.mode === 'box' && cur.label) ? cur.label : ('Гиб ' + (bIdx + 1));
                        stepText.textContent = 'Шаг ' + (this.currentStepIdx + 1) + '/' + (S.simSolverResult.isFeasible?seq.length:getGeometry().bends.length) + ' (' + name + flipIcon + ')';
                    }
                }
            }

            if (phaseEl) {
                if (this.currentStepIdx === -1) phaseEl.textContent = 'Готовая деталь';
                else phaseEl.textContent = this.currentPhaseText || 'Лист в матрице';
            }

            if (scrubber && !this.isUserScrubbing) {
                scrubber.value = this.currentStepIdx === -1 ? 100 : Math.round(this.progress * 100);
            }

            if (playLabel) playLabel.textContent = this.isPlaying ? 'Пауза' : 'Симуляция';
            if (playIcon) {
                playIcon.innerHTML = this.isPlaying
                    ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>'
                    : '<path d="M8 5v14l11-7z"/>';
            }
        }
    };

    function init(options) {
        getGeometry = options.getGeometry;
        getDims = options.getDims;
        ensureThree = options.ensureThree;
        controller.init();
    }

    KB.simulation = Object.freeze({
        init: init,
        updateSolver: updateSolver,
        solve: solveBendSequence,
        controller: controller
    });
})(window.KB = window.KB || {});
