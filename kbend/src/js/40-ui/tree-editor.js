/* 40-ui: редактор дерева граней коробочки (режим 'box'). */
(function (KB) {
    "use strict";

    var S = KB.state;
    var constants = KB.core.constants;
    var treeModel = KB.model.tree;
    var SIDE_LABELS = constants.SIDE_LABELS;
    var SIDES = constants.SIDES;

    var callbacks = {
        scheduleRedraw: function () {},
        redraw: function () {},
        showFinishedPart: function () {}
    };

    function escapeHtml(str) {
        return String(str === undefined || str === null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function ensureTree() {
        if (!S.sheetTree) {
            S.sheetTree = treeModel.createPresetTree(S.activePreset3D || 'box');
            S.selectedFaceId = 'root';
            S.selectedBendIdx = -1;
        }
        return S.sheetTree;
    }

    function applyPreset3D(presetName) {
        S.activePreset3D = presetName;
        S.sheetTree = treeModel.createPresetTree(presetName);
        S.selectedFaceId = 'root';
        S.selectedBendIdx = -1;
        S.selectedBendId = null;
        S.simSolverResult = null;
        S.simSolverSignature = '';
        callbacks.showFinishedPart(true);
        render();
        callbacks.redraw();
    }

    function selectFace(faceId) {
        var tree = ensureTree();
        if (!treeModel.findFace(tree, faceId)) faceId = 'root';
        S.selectedFaceId = faceId;
        var bend = treeModel.listBends(tree).find(function (b) {return b.childFaceId === faceId;});
        S.selectedBendIdx = bend ? bend.bendIndex : -1;
        S.selectedBendId = bend ? bend.bendId : null;
        render();
        callbacks.redraw();
    }

    function selectBend(bendIdx) {
        S.selectedBendIdx = bendIdx;
        var tree = ensureTree();
        var found = treeModel.findBend(tree, bendIdx);
        if (found) {
            S.selectedBendId = found.branch.bendId;
            S.selectedFaceId = found.branch.face.id;
        }
        render();
        callbacks.redraw();
    }

    function addFlangeAt(faceId, side) {
        var tree = ensureTree();
        var br = treeModel.addFlange(tree, faceId, side, {});
        if (!br) return;
        S.selectedFaceId = br.face.id;
        S.selectedBendIdx = br.bendIndex;
        S.selectedBendId = br.bendId;
        callbacks.showFinishedPart(true);
        render();
        callbacks.redraw();
    }

    function findPunchBadge(bendIndex) {
        if (!S.simSolverResult || !S.simSolverResult.sequence) return '';
        var st = S.simSolverResult.sequence.find(function (item) { return item.bendIndex === bendIndex; });
        if (!st || !st.punchPlan || !st.punchPlan.ok) return '';
        if (!st.punchPlan.isSegmented) return '';
        return '<span class="tree-seg-badge" title="Секции пуансона: ' + escapeHtml(st.punchPlan.label) + '">Секц. ' + st.punchPlan.totalWidth + '</span>';
    }

    function syncBadges() {
        var container = document.getElementById('treeEditor');
        if (!container) return;
        container.querySelectorAll('[data-seg-badge-idx]').forEach(function (slot) {
            var idx = parseInt(slot.getAttribute('data-seg-badge-idx'), 10);
            slot.innerHTML = Number.isFinite(idx) ? findPunchBadge(idx) : '';
        });
    }

    function render() {
        var container = document.getElementById('treeEditor');
        if (!container) return;
        var tree = ensureTree();
        var selFound = treeModel.findFace(tree, S.selectedFaceId) || treeModel.findFace(tree, 'root');
        S.selectedFaceId = selFound.face.id;

        var relief = treeModel.normalizeCornerRelief(tree.cornerRelief);
        var bends = treeModel.listBends(tree);

        var html = '';

        // 1. Быстрые пресеты 3D
        var presets3D = [
            { id: 'box',         label: 'Коробочка' },
            { id: 'tray_inward', label: 'Лоток внутрь' },
            { id: 'cassette',    label: 'Кассета' },
            { id: 'lid_tabs',    label: 'Крышка с ушками' }
        ];
        html += '<div class="input-group"><div class="label-row"><label>📦 Пресеты 3D-деталей</label></div><div class="preset-group" id="presets3D">';
        for (var p = 0; p < presets3D.length; p++) {
            var pr = presets3D[p];
            var activeCls = (S.activePreset3D === pr.id) ? ' active-preset' : '';
            html += '<span class="preset-btn' + activeCls + '" data-preset3d="' + pr.id + '">' + pr.label + '</span>';
        }
        html += '</div></div>';

        // 2. Основание (дно) и угловая разгрузка
        var sizeLabel = relief.type === 'round' ? 'Радиус разгр., мм' : (relief.type === 'rect_relief' ? 'Размер выреза, мм' : 'Катет скоса, мм');
        var radiusField = (relief.type !== 'rect')
            ? '<div class="tree-field"><label>' + sizeLabel + '</label><input type="number" id="treeReliefRadius" value="' + relief.radius + '" min="0.5" max="25" step="0.5"></div>'
            : '';

        html += '<div class="tree-card">' +
            '<div class="tree-card-title"><span>Основание (дно) и углы</span><span>' + tree.root.width + ' × ' + tree.root.length + ' мм</span></div>' +
            '<div class="tree-grid-2">' +
                '<div class="tree-field"><label>Ширина X, мм</label><input type="number" id="treeRootW" value="' + tree.root.width + '" min="10" max="4050" step="1"></div>' +
                '<div class="tree-field"><label>Глубина Y, мм</label><input type="number" id="treeRootL" value="' + tree.root.length + '" min="10" max="4050" step="1"></div>' +
                '<div class="tree-field"><label>Угловой вырез</label>' +
                    '<select id="treeReliefType">' +
                        '<option value="rect"' + (relief.type === 'rect' ? ' selected' : '') + '>Прямой вырез</option>' +
                        '<option value="rect_relief"' + (relief.type === 'rect_relief' ? ' selected' : '') + '>Прямоугольная разгрузка</option>' +
                        '<option value="round"' + (relief.type === 'round' ? ' selected' : '') + '>Круглая разгрузка</option>' +
                        '<option value="miter45"' + (relief.type === 'miter45' ? ' selected' : '') + '>Скос 45°</option>' +
                    '</select>' +
                '</div>' +
                '<div class="tree-field"><label>Зазор в углу, мм</label><input type="number" id="treeReliefGap" value="' + relief.gap + '" min="0" max="10" step="0.1"></div>' +
                radiusField +
            '</div>' +
        '</div>';

        // 3. Интерактивный крест сторон выбранной грани (добавление полок с любой стороны!)
        var isRootSel = (selFound.parent === null);
        html += '<div class="tree-card">' +
            '<div class="tree-card-title">' +
                '<span>Грань: ' + escapeHtml(selFound.face.label) + '</span>' +
                (isRootSel ? '<span style="color:#34d399;">Клик по стороне = полка</span>' : '<button type="button" class="preset-btn" data-select-face="root">← К дну</button>') +
            '</div>' +
            '<div class="side-pad">';

        for (var si = 0; si < SIDES.length; si++) {
            var side = SIDES[si];
            var sideCls = 'side-' + side;
            if (!isRootSel && side === 'bottom') {
                html += '<button type="button" class="side-pad-btn parent-edge ' + sideCls + '" data-select-face="' + selFound.parent.id + '" title="Перейти к родительской грани">↑ ' + escapeHtml(selFound.parent.label) + '</button>';
            } else {
                var br = selFound.face.children && selFound.face.children[side];
                if (br) {
                    html += '<button type="button" class="side-pad-btn used ' + sideCls + '" data-select-face="' + br.face.id + '" title="Выбрать грань ' + escapeHtml(br.face.label) + '">Г' + (br.bendIndex + 1) + ': ' + br.face.length + ' мм</button>';
                } else {
                    html += '<button type="button" class="side-pad-btn free ' + sideCls + '" data-add-flange-face="' + selFound.face.id + '" data-add-flange-side="' + side + '" title="Добавить полку на сторону ' + SIDE_LABELS[side] + '">+ ' + SIDE_LABELS[side] + '</button>';
                }
            }
        }
        html += '<div class="side-pad-center" data-select-face="' + selFound.face.id + '">' + escapeHtml(selFound.face.label) + '<span style="font-size:0.65rem;color:#93c5fd;">' + Math.round(selFound.effectiveWidth) + '×' + Math.round(selFound.effectiveLength) + '</span></div>';
        html += '</div></div>';

        // 4. Список всех гибов дерева
        for (var bi = 0; bi < bends.length; bi++) {
            var b = bends[bi];
            var dirClass = b.direction > 0 ? 'dir-up' : 'dir-down';
            var dirLabel = b.direction > 0 ? 'Вверх' : 'Вниз';
            var selClass = (b.bendIndex === S.selectedBendIdx) ? ' selected' : '';
            var indentPx = Math.min(24, b.depth * 12);
            var fullTitle = 'Г' + (b.bendIndex + 1) + ' · ' + b.label;

            html += '<div class="bend-item' + selClass + '" data-tree-bend-idx="' + b.bendIndex + '" style="margin-left:' + indentPx + 'px;">' +
                '<div class="bend-item-header">' +
                    '<span class="bend-item-label" title="' + escapeHtml(fullTitle) + '">' + escapeHtml(fullTitle) + '</span>' +
                    '<div class="bend-item-actions">' +
                        '<span class="tree-seg-slot" data-seg-badge-idx="' + b.bendIndex + '">' + findPunchBadge(b.bendIndex) + '</span>' +
                        '<button type="button" class="preset-btn" data-select-face="' + b.childFaceId + '" title="Добавить дочернюю отбортовку к этой полке">+ Полка</button>' +
                        '<button type="button" class="dir-btn ' + dirClass + '" data-tree-flip="' + b.bendId + '">' + dirLabel + '</button>' +
                        '<button type="button" class="del-bend-btn" data-tree-del="' + b.bendId + '" title="Удалить полку">✕</button>' +
                    '</div>' +
                '</div>' +
                '<div class="tree-bend-meta">' +
                    '<span>Высота:</span>' +
                    '<input type="number" data-tree-len="' + b.bendId + '" value="' + b.flangeLength + '" min="6" max="2000" step="1">' +
                    '<span>Угол:</span>' +
                    '<input type="number" data-tree-angle="' + b.bendId + '" value="' + b.angle + '" min="60" max="170" step="1">' +
                    '<span>Отст. Л/П:</span>' +
                    '<input type="number" data-tree-inL="' + b.bendId + '" value="' + (b.branch.insetLeft || 0) + '" min="0" max="4000" step="1" title="Подрезка слева, мм">' +
                    '<input type="number" data-tree-inR="' + b.bendId + '" value="' + (b.branch.insetRight || 0) + '" min="0" max="4000" step="1" title="Подрезка справа, мм">' +
                '</div>' +
            '</div>';
        }

        container.innerHTML = html;
        attachEvents(container);
    }

    function attachEvents(container) {
        container.querySelectorAll('[data-preset3d]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                applyPreset3D(btn.getAttribute('data-preset3d'));
            });
        });

        var rootW = document.getElementById('treeRootW');
        var rootL = document.getElementById('treeRootL');
        var relType = document.getElementById('treeReliefType');
        var relGap = document.getElementById('treeReliefGap');
        var relRad = document.getElementById('treeReliefRadius');

        if (rootW) rootW.addEventListener('input', function () {
            treeModel.updateFace(S.sheetTree, 'root', { width: parseFloat(rootW.value) || 200 });
            callbacks.scheduleRedraw();
        });
        if (rootL) rootL.addEventListener('input', function () {
            treeModel.updateFace(S.sheetTree, 'root', { length: parseFloat(rootL.value) || 150 });
            callbacks.scheduleRedraw();
        });
        if (relType) relType.addEventListener('change', function () {
            S.sheetTree.cornerRelief.type = relType.value;
            render();
            callbacks.redraw();
        });
        if (relGap) relGap.addEventListener('input', function () {
            S.sheetTree.cornerRelief.gap = Math.max(0, parseFloat(relGap.value) || 0);
            callbacks.scheduleRedraw();
        });
        if (relRad) relRad.addEventListener('input', function () {
            S.sheetTree.cornerRelief.radius = Math.max(0.5, parseFloat(relRad.value) || 2.5);
            callbacks.scheduleRedraw();
        });

        container.querySelectorAll('[data-select-face]').forEach(function (el) {
            el.addEventListener('click', function (e) {
                e.stopPropagation();
                selectFace(el.getAttribute('data-select-face'));
            });
        });

        container.querySelectorAll('[data-add-flange-face]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                addFlangeAt(btn.getAttribute('data-add-flange-face'), btn.getAttribute('data-add-flange-side'));
            });
        });

        container.querySelectorAll('[data-tree-flip]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                treeModel.flipBend(S.sheetTree, btn.getAttribute('data-tree-flip'));
                render();
                callbacks.redraw();
            });
        });

        container.querySelectorAll('[data-tree-del]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                treeModel.removeFlange(S.sheetTree, btn.getAttribute('data-tree-del'));
                S.selectedBendIdx = -1;
                S.selectedFaceId = 'root';
                callbacks.showFinishedPart(true);
                render();
                callbacks.redraw();
            });
        });

        container.querySelectorAll('[data-tree-len]').forEach(function (inp) {
            inp.addEventListener('input', function () {
                treeModel.updateBend(S.sheetTree, inp.getAttribute('data-tree-len'), { flangeLength: parseFloat(inp.value) || 20 });
                callbacks.scheduleRedraw();
            });
        });

        container.querySelectorAll('[data-tree-angle]').forEach(function (inp) {
            KB.ui.editor.bindAngleInput(inp, function (angle) {
                treeModel.updateBend(S.sheetTree, inp.getAttribute('data-tree-angle'), { angle: angle });
                callbacks.scheduleRedraw();
            });
        });

        container.querySelectorAll('[data-tree-inL]').forEach(function (inp) {
            inp.addEventListener('input', function () {
                treeModel.updateBend(S.sheetTree, inp.getAttribute('data-tree-inL'), { insetLeft: parseFloat(inp.value) || 0 });
                callbacks.scheduleRedraw();
            });
        });

        container.querySelectorAll('[data-tree-inR]').forEach(function (inp) {
            inp.addEventListener('input', function () {
                treeModel.updateBend(S.sheetTree, inp.getAttribute('data-tree-inR'), { insetRight: parseFloat(inp.value) || 0 });
                callbacks.scheduleRedraw();
            });
        });

        container.querySelectorAll('[data-tree-bend-idx]').forEach(function (card) {
            card.addEventListener('click', function (e) {
                if (e.target.closest('input') || e.target.closest('button')) return;
                selectBend(parseInt(card.getAttribute('data-tree-bend-idx'), 10));
            });
        });
    }

    function init(options) {
        options = options || {};
        if (options.scheduleRedraw) callbacks.scheduleRedraw = options.scheduleRedraw;
        if (options.redraw) callbacks.redraw = options.redraw;
        if (options.showFinishedPart) callbacks.showFinishedPart = options.showFinishedPart;
    }

    KB.ui = KB.ui || {};
    KB.ui.treeEditor = Object.freeze({
        init: init,
        render: render,
        syncBadges: syncBadges,
        ensureTree: ensureTree,
        applyPreset3D: applyPreset3D,
        selectFace: selectFace,
        selectBend: selectBend,
        addFlangeAt: addFlangeAt
    });
})(window.KB = window.KB || {});
