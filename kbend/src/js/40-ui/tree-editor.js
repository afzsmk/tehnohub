/* 40-ui: редактор дерева граней коробочки (режим 'box'). */
(function (KB) {
    "use strict";

    var S = KB.state;
    var treeModel = KB.model.tree;

    var callbacks = {
        redraw: function () {},
        showFinishedPart: function () {}
    };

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
        callbacks.redraw();
    }

    function selectFace(faceId) {
        var tree = ensureTree();
        if (!treeModel.findFace(tree, faceId)) faceId = 'root';
        S.selectedFaceId = faceId;
        var bend = treeModel.listBends(tree).find(function (b) {return b.childFaceId === faceId;});
        S.selectedBendIdx = bend ? bend.bendIndex : -1;
        S.selectedBendId = bend ? bend.bendId : null;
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
        callbacks.redraw();
    }

    function init(options) {
        options = options || {};
        if (options.redraw) callbacks.redraw = options.redraw;
        if (options.showFinishedPart) callbacks.showFinishedPart = options.showFinishedPart;
    }

    KB.ui = KB.ui || {};
    KB.ui.treeEditor = Object.freeze({
        init: init,
        ensureTree: ensureTree,
        applyPreset3D: applyPreset3D,
        selectFace: selectFace,
        selectBend: selectBend,
        addFlangeAt: addFlangeAt
    });
})(window.KB = window.KB || {});
