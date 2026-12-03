/* 10-model: дерево граней листовой детали (Fold Tree). Без DOM и Three.js. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    KB.model = KB.model || {};

    var constants = KB.core.constants;
    var SIDES = constants.SIDES;
    var SIDE_LABELS = constants.SIDE_LABELS;
    var DEFAULT_CORNER_RELIEF = constants.DEFAULT_CORNER_RELIEF;

    var idSeq = 1;

    function nextId(prefix) {
        return prefix + '_' + (idSeq++);
    }

    function clampNumber(val, min, max, fallback) {
        var n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
    }

    function normalizeCornerRelief(relief) {
        var r = relief || {};
        var type = (r.type === 'round' || r.type === 'miter45' || r.type === 'rect_relief') ? r.type : 'rect';
        return {
            type: type,
            gap: clampNumber(r.gap, 0, 10, DEFAULT_CORNER_RELIEF.gap),
            radius: clampNumber(r.radius, 0.5, 25, DEFAULT_CORNER_RELIEF.radius)
        };
    }

    function createRootFace(width, length, label) {
        return {
            id: 'root',
            label: label || 'Дно',
            width: clampNumber(width, 10, 4050, 200),
            length: clampNumber(length, 10, 4050, 150),
            offsetAlongEdge: 0,
            children: {}
        };
    }

    function createTree(width, length, cornerRelief) {
        var tree = {
            version: 2,
            root: createRootFace(width, length, 'Дно'),
            cornerRelief: normalizeCornerRelief(cornerRelief)
        };
        reindexTree(tree);
        return tree;
    }

    function cloneFace(face) {
        var copy = {
            id: face.id,
            label: face.label,
            width: face.width,
            length: face.length,
            offsetAlongEdge: face.offsetAlongEdge || 0,
            children: {}
        };
        for (var i = 0; i < SIDES.length; i++) {
            var side = SIDES[i];
            var br = face.children && face.children[side];
            if (br) {
                copy.children[side] = {
                    bendId: br.bendId,
                    bendIndex: br.bendIndex,
                    angle: br.angle,
                    direction: br.direction >= 0 ? 1 : -1,
                    insetLeft: br.insetLeft || 0,
                    insetRight: br.insetRight || 0,
                    face: cloneFace(br.face)
                };
            }
        }
        return copy;
    }

    function cloneTree(tree) {
        if (!tree || !tree.root) return null;
        return {
            version: tree.version || 2,
            root: cloneFace(tree.root),
            cornerRelief: normalizeCornerRelief(tree.cornerRelief)
        };
    }

    // Определяет длину ребра родительской грани на указанной стороне.
    // В локальной СК грани:
    //   'top' / 'bottom' — горизонтальные рёбра длиной parentWidth;
    //   'left' / 'right' — вертикальные рёбра длиной parentLength.
    function getSideSpan(faceWidth, faceLength, side) {
        return (side === 'top' || side === 'bottom') ? faceWidth : faceLength;
    }

    // Возвращает фактическую ширину дочерней грани вдоль линии гиба.
    function getEffectiveBranchWidth(parentWidth, parentLength, side, branch) {
        var parentSpan = getSideSpan(parentWidth, parentLength, side);
        var insetL = Math.max(0, Number(branch.insetLeft) || 0);
        var insetR = Math.max(0, Number(branch.insetRight) || 0);
        var avail = Math.max(4, parentSpan - insetL - insetR);
        if (branch.face && branch.face.width !== null && branch.face.width !== undefined) {
            return Math.max(4, Math.min(avail, Number(branch.face.width) || avail));
        }
        return avail;
    }

    // Рекурсивная переиндексация гибов (0..N-1) и синхронизация счётчика ID.
    function reindexTree(tree) {
        if (!tree || !tree.root) return 0;
        var index = 0;

        function walk(face, parentW, parentL) {
            if (face.id && face.id.indexOf('f_') === 0) {
                var fNum = parseInt(face.id.slice(2), 10);
                if (Number.isFinite(fNum) && fNum >= idSeq) idSeq = fNum + 1;
            }
            if (!face.children) face.children = {};
            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                var br = face.children[side];
                if (!br) continue;
                if (!br.bendId) br.bendId = nextId('b');
                if (br.bendId.indexOf('b_') === 0) {
                    var bNum = parseInt(br.bendId.slice(2), 10);
                    if (Number.isFinite(bNum) && bNum >= idSeq) idSeq = bNum + 1;
                }
                br.bendIndex = index++;
                br.angle = clampNumber(br.angle, 60, 170, 90);
                br.direction = br.direction >= 0 ? 1 : -1;
                br.insetLeft = Math.max(0, Number(br.insetLeft) || 0);
                br.insetRight = Math.max(0, Number(br.insetRight) || 0);
                var childW = getEffectiveBranchWidth(parentW, parentL, side, br);
                var childL = clampNumber(br.face.length, 6, 2000, 40);
                br.face.length = childL;
                walk(br.face, childW, childL);
            }
        }

        walk(tree.root, tree.root.width, tree.root.length);
        return index;
    }

    // Для дочерней грани ребро 'bottom' занято родителем (это линия крепления к родителю).
    // Поэтому к дочерней грани можно присоединять полки на 'top' (продолжение), 'left' и 'right' (боковые ушки).
    function getAvailableSides(tree, faceId) {
        var found = findFace(tree, faceId);
        if (!found) return [];
        var isRoot = (found.parent === null);
        var free = [];
        for (var i = 0; i < SIDES.length; i++) {
            var side = SIDES[i];
            if (!isRoot && side === 'bottom') continue;
            if (!found.face.children || !found.face.children[side]) {
                free.push(side);
            }
        }
        return free;
    }

    function findFace(tree, faceId) {
        if (!tree || !tree.root) return null;
        var result = null;

        function walk(face, parent, parentSide, parentBranch, depth, effWidth) {
            if (face.id === faceId) {
                result = {
                    face: face,
                    parent: parent,
                    parentSide: parentSide,
                    parentBranch: parentBranch,
                    depth: depth,
                    effectiveWidth: effWidth,
                    effectiveLength: face.length
                };
                return;
            }
            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                var br = face.children && face.children[side];
                if (!br) continue;
                var childW = getEffectiveBranchWidth(effWidth, face.length, side, br);
                walk(br.face, face, side, br, depth + 1, childW);
                if (result) return;
            }
        }

        walk(tree.root, null, null, null, 0, tree.root.width);
        return result;
    }

    function findBend(tree, bendKey) {
        if (!tree || !tree.root) return null;
        var byIndex = (typeof bendKey === 'number');
        var result = null;

        function walk(face, depth, effWidth) {
            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                var br = face.children && face.children[side];
                if (!br) continue;
                var childW = getEffectiveBranchWidth(effWidth, face.length, side, br);
                if ((byIndex && br.bendIndex === bendKey) || (!byIndex && br.bendId === bendKey)) {
                    result = {
                        branch: br,
                        parentFace: face,
                        side: side,
                        depth: depth,
                        edgeLength: childW
                    };
                    return;
                }
                walk(br.face, depth + 1, childW);
                if (result) return;
            }
        }

        walk(tree.root, 0, tree.root.width);
        return result;
    }

    function listFaces(tree) {
        if (!tree || !tree.root) return [];
        var out = [];

        function walk(face, parentId, parentSide, depth, effWidth) {
            out.push({
                id: face.id,
                label: face.label,
                parentId: parentId,
                parentSide: parentSide,
                depth: depth,
                width: effWidth,
                length: face.length,
                face: face
            });
            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                var br = face.children && face.children[side];
                if (!br) continue;
                var childW = getEffectiveBranchWidth(effWidth, face.length, side, br);
                walk(br.face, face.id, side, depth + 1, childW);
            }
        }

        walk(tree.root, null, null, 0, tree.root.width);
        return out;
    }

    function listBends(tree) {
        if (!tree || !tree.root) return [];
        var out = [];

        function walk(face, depth, effWidth) {
            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                var br = face.children && face.children[side];
                if (!br) continue;
                var childW = getEffectiveBranchWidth(effWidth, face.length, side, br);
                var hasGrandchildren = false;
                for (var j = 0; j < SIDES.length; j++) {
                    if (br.face.children && br.face.children[SIDES[j]]) {
                        hasGrandchildren = true;
                        break;
                    }
                }
                out.push({
                    bendId: br.bendId,
                    bendIndex: br.bendIndex,
                    parentFaceId: face.id,
                    childFaceId: br.face.id,
                    side: side,
                    depth: depth,
                    isLeafBend: !hasGrandchildren,
                    edgeLength: childW,
                    flangeLength: br.face.length,
                    angle: br.angle,
                    direction: br.direction,
                    label: br.face.label || ('Гиб ' + (br.bendIndex + 1)),
                    branch: br
                });
                walk(br.face, depth + 1, childW);
            }
        }

        walk(tree.root, 0, tree.root.width);
        return out;
    }

    function addFlange(tree, parentFaceId, side, options) {
        if (!tree || !tree.root) return null;
        if (SIDES.indexOf(side) === -1) return null;
        var found = findFace(tree, parentFaceId);
        if (!found) return null;
        if (found.parent !== null && side === 'bottom') return null;
        if (!found.face.children) found.face.children = {};
        if (found.face.children[side]) return null;

        var opts = options || {};
        var isRootChild = (found.parent === null);
        var defaultLabel = isRootChild
            ? ('Стенка (' + SIDE_LABELS[side] + ')')
            : (side === 'top' ? ('Отбортовка (' + found.face.label + ')') : ('Ушко ' + SIDE_LABELS[side]));

        var childFace = {
            id: opts.faceId || nextId('f'),
            label: opts.label || defaultLabel,
            width: (opts.width !== undefined && opts.width !== null) ? clampNumber(opts.width, 4, 4050, null) : null,
            length: clampNumber(opts.length, 6, 2000, isRootChild ? 40 : 20),
            offsetAlongEdge: clampNumber(opts.offsetAlongEdge, -2000, 2000, 0),
            children: {}
        };

        var branch = {
            bendId: opts.bendId || nextId('b'),
            bendIndex: 0,
            angle: clampNumber(opts.angle, 60, 170, 90),
            direction: (opts.direction === -1) ? -1 : 1,
            insetLeft: Math.max(0, Number(opts.insetLeft) || 0),
            insetRight: Math.max(0, Number(opts.insetRight) || 0),
            face: childFace
        };

        found.face.children[side] = branch;
        reindexTree(tree);
        return branch;
    }

    function removeFlange(tree, bendKey) {
        var found = findBend(tree, bendKey);
        if (!found) return false;
        delete found.parentFace.children[found.side];
        reindexTree(tree);
        return true;
    }

    function updateFace(tree, faceId, patch) {
        var found = findFace(tree, faceId);
        if (!found || !patch) return false;
        var f = found.face;
        if (patch.label !== undefined) f.label = String(patch.label).trim() || f.label;
        if (patch.length !== undefined) f.length = clampNumber(patch.length, 6, 4050, f.length);
        if (patch.width !== undefined) {
            if (found.parent === null) {
                f.width = clampNumber(patch.width, 10, 4050, f.width);
            } else {
                f.width = (patch.width === null || patch.width === '') ? null : clampNumber(patch.width, 4, 4050, null);
            }
        }
        if (patch.offsetAlongEdge !== undefined) {
            f.offsetAlongEdge = clampNumber(patch.offsetAlongEdge, -2000, 2000, 0);
        }
        reindexTree(tree);
        return true;
    }

    function updateBend(tree, bendKey, patch) {
        var found = findBend(tree, bendKey);
        if (!found || !patch) return false;
        var br = found.branch;
        if (patch.angle !== undefined) br.angle = clampNumber(patch.angle, 60, 170, br.angle);
        if (patch.direction !== undefined) br.direction = patch.direction >= 0 ? 1 : -1;
        if (patch.insetLeft !== undefined) br.insetLeft = Math.max(0, Number(patch.insetLeft) || 0);
        if (patch.insetRight !== undefined) br.insetRight = Math.max(0, Number(patch.insetRight) || 0);
        if (patch.flangeLength !== undefined) br.face.length = clampNumber(patch.flangeLength, 6, 2000, br.face.length);
        reindexTree(tree);
        return true;
    }

    function flipBend(tree, bendKey) {
        var found = findBend(tree, bendKey);
        if (!found) return false;
        found.branch.direction *= -1;
        return true;
    }

    // Пресеты 3D-деталей типа коробочка / лоток / кассета / крышка с ушками.
    function createPresetTree(presetName) {
        var tree;
        if (presetName === 'tray_inward') {
            tree = createTree(240, 160, { type: 'rect', gap: 0.3, radius: 2.0 });
            var topBr = addFlange(tree, 'root', 'top', { length: 45, angle: 90, direction: 1, label: 'Стенка задняя' });
            var botBr = addFlange(tree, 'root', 'bottom', { length: 45, angle: 90, direction: 1, label: 'Стенка передняя' });
            addFlange(tree, 'root', 'left', { length: 45, angle: 90, direction: 1, label: 'Стенка левая' });
            addFlange(tree, 'root', 'right', { length: 45, angle: 90, direction: 1, label: 'Стенка правая' });
            addFlange(tree, topBr.face.id, 'top', { length: 20, angle: 90, direction: 1, insetLeft: 2, insetRight: 2, label: 'Отбортовка зад.' });
            addFlange(tree, botBr.face.id, 'top', { length: 20, angle: 90, direction: 1, insetLeft: 2, insetRight: 2, label: 'Отбортовка пер.' });
        } else if (presetName === 'cassette') {
            tree = createTree(300, 200, { type: 'miter45', gap: 0.5, radius: 2.0 });
            var sTop = addFlange(tree, 'root', 'top', { length: 35, angle: 90, direction: 1, label: 'Борт верхний' });
            var sBot = addFlange(tree, 'root', 'bottom', { length: 35, angle: 90, direction: 1, label: 'Борт нижний' });
            var sLeft = addFlange(tree, 'root', 'left', { length: 35, angle: 90, direction: 1, label: 'Борт левый' });
            var sRight = addFlange(tree, 'root', 'right', { length: 35, angle: 90, direction: 1, label: 'Борт правый' });
            addFlange(tree, sTop.face.id, 'top', { length: 20, angle: 90, direction: -1, label: 'Фланец верх.' });
            addFlange(tree, sBot.face.id, 'top', { length: 20, angle: 90, direction: -1, label: 'Фланец ниж.' });
            addFlange(tree, sLeft.face.id, 'top', { length: 20, angle: 90, direction: -1, label: 'Фланец лев.' });
            addFlange(tree, sRight.face.id, 'top', { length: 20, angle: 90, direction: -1, label: 'Фланец прав.' });
        } else if (presetName === 'lid_tabs') {
            tree = createTree(200, 150, { type: 'round', gap: 0.3, radius: 2.5 });
            var lTop = addFlange(tree, 'root', 'top', { length: 35, angle: 90, direction: 1, insetLeft: 3, insetRight: 3, label: 'Стенка задняя' });
            var lBot = addFlange(tree, 'root', 'bottom', { length: 35, angle: 90, direction: 1, insetLeft: 3, insetRight: 3, label: 'Стенка передняя' });
            addFlange(tree, 'root', 'left', { length: 35, angle: 90, direction: 1, label: 'Стенка левая' });
            addFlange(tree, 'root', 'right', { length: 35, angle: 90, direction: 1, label: 'Стенка правая' });
            addFlange(tree, lTop.face.id, 'left', { length: 18, angle: 90, direction: 1, insetLeft: 4, insetRight: 4, label: 'Ушко зад. лев.' });
            addFlange(tree, lTop.face.id, 'right', { length: 18, angle: 90, direction: 1, insetLeft: 4, insetRight: 4, label: 'Ушко зад. прав.' });
            addFlange(tree, lBot.face.id, 'left', { length: 18, angle: 90, direction: 1, insetLeft: 4, insetRight: 4, label: 'Ушко пер. лев.' });
            addFlange(tree, lBot.face.id, 'right', { length: 18, angle: 90, direction: 1, insetLeft: 4, insetRight: 4, label: 'Ушко пер. прав.' });
        } else {
            // Классическая 4-сторонняя коробочка ('box')
            tree = createTree(200, 150, { type: 'rect', gap: 0.3, radius: 2.0 });
            addFlange(tree, 'root', 'top', { length: 40, angle: 90, direction: 1, label: 'Стенка задняя' });
            addFlange(tree, 'root', 'right', { length: 40, angle: 90, direction: 1, label: 'Стенка правая' });
            addFlange(tree, 'root', 'bottom', { length: 40, angle: 90, direction: 1, label: 'Стенка передняя' });
            addFlange(tree, 'root', 'left', { length: 40, angle: 90, direction: 1, label: 'Стенка левая' });
        }
        reindexTree(tree);
        return tree;
    }

    // Конвертация классического 1D-профиля (segments + bends + bendLength) в дерево граней.
    function fromLinearProfile(segments, bends, bendLength) {
        if (!Array.isArray(segments) || segments.length === 0) return null;
        var L = clampNumber(bendLength, 10, 4050, 100);
        var anchorIdx = Math.floor((segments.length - 1) / 2);
        var tree = createTree(segments[anchorIdx].length, L, DEFAULT_CORNER_RELIEF);
        tree.root.label = 'Сегмент ' + (anchorIdx + 1);

        // Ветка вправо (сегменты anchorIdx+1 .. N-1)
        var curFaceId = 'root';
        for (var i = anchorIdx; i < bends.length; i++) {
            var sideR = (curFaceId === 'root') ? 'right' : 'top';
            var bR = bends[i];
            var nextSegR = segments[i + 1];
            if (!nextSegR) break;
            var brR = addFlange(tree, curFaceId, sideR, {
                length: nextSegR.length,
                angle: bR.angle,
                direction: bR.direction,
                label: (i + 1 === segments.length - 1) ? ('Полка ' + (i + 2)) : ('Сегмент ' + (i + 2))
            });
            curFaceId = brR.face.id;
        }

        // Ветка влево (сегменты anchorIdx-1 .. 0)
        curFaceId = 'root';
        for (var j = anchorIdx - 1; j >= 0; j--) {
            var sideL = (curFaceId === 'root') ? 'left' : 'top';
            var bL = bends[j];
            var nextSegL = segments[j];
            if (!nextSegL) break;
            var brL = addFlange(tree, curFaceId, sideL, {
                length: nextSegL.length,
                angle: bL.angle,
                direction: bL.direction,
                label: (j === 0) ? 'Полка 1' : ('Сегмент ' + (j + 1))
            });
            curFaceId = brL.face.id;
        }

        reindexTree(tree);
        return tree;
    }

    function validateTreeStructure(tree) {
        var errors = [];
        if (!tree || !tree.root) {
            return ['Отсутствует корневая грань детали'];
        }
        var bends = listBends(tree);
        if (bends.length > 16) {
            errors.push('Слишком много гибов (' + bends.length + '), максимум 16');
        }
        for (var i = 0; i < bends.length; i++) {
            var b = bends[i];
            if (b.edgeLength < 4) {
                errors.push('Гиб "' + b.label + '": ширина ребра меньше 4 мм');
            }
            if (b.flangeLength < 6) {
                errors.push('Гиб "' + b.label + '": высота полки меньше 6 мм');
            }
        }
        return errors;
    }

    KB.model.tree = Object.freeze({
        createRootFace: createRootFace,
        createTree: createTree,
        cloneTree: cloneTree,
        normalizeCornerRelief: normalizeCornerRelief,
        getSideSpan: getSideSpan,
        getEffectiveBranchWidth: getEffectiveBranchWidth,
        reindexTree: reindexTree,
        getAvailableSides: getAvailableSides,
        findFace: findFace,
        findBend: findBend,
        listFaces: listFaces,
        listBends: listBends,
        addFlange: addFlange,
        removeFlange: removeFlange,
        updateFace: updateFace,
        updateBend: updateBend,
        flipBend: flipBend,
        createPresetTree: createPresetTree,
        fromLinearProfile: fromLinearProfile,
        validateTreeStructure: validateTreeStructure
    });
})(typeof window !== 'undefined' ? window : globalThis);
