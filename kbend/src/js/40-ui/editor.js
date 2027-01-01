/* 40-ui: редактор сегментов и гибов. */
(function (KB) {
    "use strict";

    var S = KB.state;
    var minAngle = KB.model.geometry.minDieAngle;

    // Не меняем модель при вводе первой цифры или очистке поля.
    function bindAngleInput(input, onValid) {
        var saved = input.value;
        input.min = minAngle;
        input.title = 'Угол между полками 60–170°. Для гибки нужен запас на пружинение.';
        input.addEventListener('input', function () {
            var value = input.valueAsNumber;
            if (!Number.isFinite(value) || value < minAngle || value > 170) {
                input.setAttribute('aria-invalid', 'true');
                return;
            }
            input.removeAttribute('aria-invalid');
            saved = input.value;
            onValid(value);
        });
        function finish() {
            if (input.hasAttribute('aria-invalid')) {
                input.value = saved;
                input.removeAttribute('aria-invalid');
                KB.workbench.toast('Допустимый угол между полками 60–170°. Сохранено прежнее значение ' + saved + '°.');
            }
        }
        input.addEventListener('change', finish);
        input.addEventListener('blur', finish);
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') finish();
        });
    }
    var callbacks = {
        scheduleRedraw: function () {},
        redraw: function () {},
        showFinishedPart: function () {},
        convertTo3D: function () {}
    };

    function focusInput(id) {
        var input = document.getElementById(id);
        if (!input) return;
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus();
        input.select();
        input.classList.add('input-active-flash');
        setTimeout(function () { input.classList.remove('input-active-flash'); }, 1200);
    }

    function setQuickAngle(idx, angle) {
        if (!S.bends[idx] || !Number.isFinite(angle) || angle < minAngle || angle > 170) return;
        S.bends[idx].angle = angle;
        render();
        callbacks.redraw();
    }

    function render() {
        var container = document.getElementById('bendEditor');
        if (!container) return;
        var html = '';

        for (var i = 0; i < S.segments.length; i++) {
            var seg = S.segments[i];
            var isEnd = i === S.segments.length - 1;
            var label = (i === 0) ? 'Полка 1' : (isEnd ? 'Полка ' + (i + 1) : 'Сегмент ' + (i + 1));

            html += '<div class="segment-item">' +
                '<div class="segment-label">' + label + '</div>' +
                '<div class="input-group" style="margin-bottom:0;">' +
                    '<div class="input-row">' +
                        '<input type="number" id="seg_' + i + '" value="' + seg.length + '" step="1" min="6" max="2000" style="flex:0 0 80px; text-align:center;">' +
                        '<span class="inner-indicator" id="inner_seg_' + i + '"></span>' +
                        '<input type="range" id="seg_' + i + 'Slider" min="6" max="500" step="1" value="' + Math.min(500, seg.length) + '">' +
                    '</div>' +
                '</div>' +
            '</div>';

            if (i < S.bends.length) {
                var b = S.bends[i];
                var dirArrow = b.direction > 0
                    ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>'
                    : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>';
                var dirLabel = b.direction > 0 ? 'Вверх' : 'Вниз';
                var dirClass = b.direction > 0 ? 'dir-up' : 'dir-down';
                var selClass = (i === S.selectedBendIdx) ? ' selected' : '';

                html += '<div class="bend-item' + selClass + '" data-bend-idx="' + i + '">' +
                    '<div class="bend-item-header">' +
                        '<span class="bend-item-label">Гиб ' + (i + 1) + '</span>' +
                        '<div class="bend-item-actions">' +
                            '<button type="button" class="preset-btn angle-preset" data-quick-angle="' + i + '" data-angle="75">75</button>' +
                            '<button type="button" class="preset-btn angle-preset" data-quick-angle="' + i + '" data-angle="90">90</button>' +
                            '<button type="button" class="preset-btn angle-preset" data-quick-angle="' + i + '" data-angle="120">120</button>' +
                            '<button type="button" class="preset-btn angle-preset" data-quick-angle="' + i + '" data-angle="150">150</button>' +
                            '<button class="dir-btn ' + dirClass + '" data-flip-bend="' + i + '" title="Перевернуть направление (D)">' +
                                dirArrow + ' ' + dirLabel +
                            '</button>' +
                            '<button class="del-bend-btn" data-del-bend="' + i + '" title="Удалить гиб">' +
                                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>' +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="input-group" style="margin-bottom:0;">' +
                        '<div class="input-row">' +
                            '<input type="number" id="bendAngle_' + i + '" value="' + b.angle + '" step="1" min="' + minAngle + '" max="170" style="flex:0 0 80px; text-align:center;">' +
                            '<input type="range" id="bendAngle_' + i + 'Slider" min="' + minAngle + '" max="170" step="1" value="' + b.angle + '">' +
                            '<span style="font-size:0.8rem; color:#8b9bb5;">°</span>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }
        }

        html += '<div class="add-btn-row">' +
            '<button class="add-btn" id="addBendBtn">' +
                '<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg> ' +
                'Добавить гиб' +
            '</button>' +
            '<button class="add-btn" id="convertTo3DBtn" title="Перенести текущий 1D-профиль в 3D-редактор коробочек и достроить боковые стенки">' +
                ' В 3D' +
            '</button>' +
        '</div>';

        container.innerHTML = html;
        attachEvents();
    }

    function attachEvents() {
        document.querySelectorAll('#bendEditor input[type=range]').forEach(function (slider) {
            slider.addEventListener('input', function (e) {
                var numId = e.target.id.replace('Slider', '');
                var num = document.getElementById(numId);
                var val = Math.round(parseFloat(e.target.value));
                if (num) num.value = val;
                if (numId.indexOf('seg_') === 0) {
                    var segIdx = parseInt(numId.split('_')[1]);
                    if (!isNaN(segIdx) && S.segments[segIdx]) S.segments[segIdx].length = val;
                } else if (numId.indexOf('bendAngle_') === 0) {
                    num.dispatchEvent(new Event('input'));
                    return;
                }
                callbacks.scheduleRedraw(true);
            });
        });

        document.querySelectorAll('#bendEditor input[type=number]').forEach(function (input) {
            if (input.id.indexOf('bendAngle_') === 0) {
                var bendIdx = parseInt(input.id.split('_')[1], 10);
                bindAngleInput(input, function (angle) {
                    S.bends[bendIdx].angle = angle;
                    document.getElementById(input.id + 'Slider').value = angle;
                    callbacks.scheduleRedraw(true);
                });
                return;
            }
            input.addEventListener('input', function (e) {
                var slider = document.getElementById(e.target.id + 'Slider');
                if (slider) slider.value = e.target.value;
                var id = e.target.id;
                var val = parseFloat(e.target.value) || 0;
                if (id.indexOf('seg_') === 0) {
                    var segIdx = parseInt(id.split('_')[1]);
                    if (!isNaN(segIdx) && S.segments[segIdx]) S.segments[segIdx].length = val;
                }
                callbacks.scheduleRedraw();
            });
        });

        document.querySelectorAll('[data-quick-angle]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                var idx = parseInt(e.currentTarget.dataset.quickAngle);
                var angle = parseFloat(e.currentTarget.dataset.angle);
                if (!isNaN(idx) && !isNaN(angle)) setQuickAngle(idx, angle);
            });
        });

        document.querySelectorAll('[data-flip-bend]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                var idx = parseInt(e.currentTarget.dataset.flipBend);
                if (!isNaN(idx) && S.bends[idx]) {
                    S.bends[idx].direction *= -1;
                    render();
                    callbacks.redraw();
                }
            });
        });

        document.querySelectorAll('[data-del-bend]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                var idx = parseInt(e.currentTarget.dataset.delBend);
                if (isNaN(idx) || S.bends.length === 0) return;
                S.bends.splice(idx, 1);
                var segIdx = idx + 1;
                if (segIdx < S.segments.length && idx < S.segments.length - 1) {
                    S.segments[idx].length += S.segments[segIdx].length;
                    S.segments.splice(segIdx, 1);
                } else if (segIdx < S.segments.length) {
                    S.segments.splice(segIdx, 1);
                }
                if (S.selectedBendIdx >= S.bends.length) S.selectedBendIdx = S.bends.length - 1;
                callbacks.showFinishedPart(true);
                render();
                callbacks.redraw();
            });
        });

        var addBend = document.getElementById('addBendBtn');
        if (addBend) {
            addBend.addEventListener('click', function () {
                var lastDir = S.bends.length > 0 ? S.bends[S.bends.length - 1].direction : 1;
                S.bends.push({ angle: 90, direction: -lastDir });
                if (S.segments.length <= S.bends.length) {
                    S.segments.splice(S.segments.length - 1, 0, { length: 80 });
                }
                callbacks.showFinishedPart(true);
                render();
                callbacks.redraw();
            });
        }

        var convBtn = document.getElementById('convertTo3DBtn');
        if (convBtn) {
            convBtn.addEventListener('click', function () {
                callbacks.convertTo3D();
            });
        }

        document.querySelectorAll('#bendEditor .bend-item').forEach(function (el) {
            el.addEventListener('click', function (e) {
                if (e.target.closest('.dir-btn') || e.target.closest('.del-bend-btn') || e.target.closest('input') || e.target.closest('button')) return;
                selectBend(parseInt(el.dataset.bendIdx), false);
            });
        });
    }

    function selectBend(idx, focus) {
        S.selectedBendIdx = idx;
        render();
        callbacks.redraw();
        if (focus) focusInput('bendAngle_' + idx);
    }

    function focusSegment(idx) {
        focusInput('seg_' + idx);
    }

    function applyPreset(name) {
        document.querySelectorAll('#profilePresets .preset-btn').forEach(function (b) {
            b.classList.remove('active-preset');
        });
        var btn = document.querySelector('[data-preset="' + name + '"]');
        if (btn) btn.classList.add('active-preset');

        if (name === 'angle') {
            S.segments = [{ length: 50 }, { length: 30 }];
            S.bends = [{ angle: 90, direction: 1 }];
        } else if (name === 'U') {
            S.segments = [{ length: 50 }, { length: 100 }, { length: 50 }];
            S.bends = [{ angle: 90, direction: 1 }, { angle: 90, direction: 1 }];
        } else if (name === 'Z') {
            S.segments = [{ length: 50 }, { length: 80 }, { length: 50 }];
            S.bends = [{ angle: 90, direction: -1 }, { angle: 90, direction: 1 }];
        } else if (name === 'korob') {
            S.segments = [{ length: 40 }, { length: 80 }, { length: 80 }, { length: 40 }];
            S.bends = [{ angle: 90, direction: 1 }, { angle: 90, direction: 1 }, { angle: 90, direction: 1 }];
        } else if (name === 'shlyapny') {
            S.segments = [{ length: 20 }, { length: 60 }, { length: 100 }, { length: 60 }, { length: 20 }];
            S.bends = [{ angle: 90, direction: -1 }, { angle: 90, direction: 1 }, { angle: 90, direction: 1 }, { angle: 90, direction: -1 }];
        } else if (name === 'shveller') {
            S.segments = [{ length: 20 }, { length: 60 }, { length: 100 }, { length: 60 }, { length: 20 }];
            S.bends = [{ angle: 90, direction: 1 }, { angle: 90, direction: 1 }, { angle: 90, direction: 1 }, { angle: 90, direction: 1 }];
        }
        S.selectedBendIdx = -1;
        callbacks.showFinishedPart(true);
        render();
        callbacks.redraw();
    }

    function init(options) {
        options = options || {};
        if (options.scheduleRedraw) callbacks.scheduleRedraw = options.scheduleRedraw;
        if (options.redraw) callbacks.redraw = options.redraw;
        if (options.showFinishedPart) callbacks.showFinishedPart = options.showFinishedPart;
        if (options.convertTo3D) callbacks.convertTo3D = options.convertTo3D;
    }

    KB.ui = KB.ui || {};
    KB.ui.editor = Object.freeze({
        bindAngleInput: bindAngleInput,
        init: init,
        render: render,
        selectBend: selectBend,
        focusSegment: focusSegment,
        applyPreset: applyPreset,
        setQuickAngle: setQuickAngle
    });
})(window.KB = window.KB || {});

