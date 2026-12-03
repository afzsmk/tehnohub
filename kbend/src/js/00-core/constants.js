/* 00-core: материалы, матрицы, секции пуансонов Durma и константы дерева граней. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    KB.core = KB.core || {};

    var materialData = {
        steel: { name: 'Сталь', Rm: 400, E: 210000, minRiS: 0.8, density: 7.85 },
        stainless: { name: 'Нерж.', Rm: 600, E: 193000, minRiS: 1.2, density: 7.90 },
        aluminum: { name: 'Алюм.', Rm: 250, E: 70000, minRiS: 1.5, density: 2.70 },
        copper: { name: 'Медь', Rm: 250, E: 117000, minRiS: 1.0, density: 8.96 }
    };

    var availableDies = [10, 16, 22, 35, 50];

    // Стандартный комплект секций пуансона Durma AD-R (в мм):
    // наборные промежуточные блоки + левый и правый "рогатые" сегменты (horn)
    // с боковой выборкой для гибки коробочек с внутренними отбортовками.
    var punchStandardInventory = [
        { width: 300, count: 4, type: 'std' },
        { width: 200, count: 2, type: 'std' },
        { width: 100, count: 4, type: 'std' },
        { width: 50,  count: 2, type: 'std' },
        { width: 40,  count: 2, type: 'std' },
        { width: 20,  count: 2, type: 'std' },
        { width: 15,  count: 2, type: 'std' },
        { width: 10,  count: 2, type: 'std' }
    ];

    var punchHornSpecs = {
        left:  { width: 100, hornOverhang: 25, hornCutoutHeight: 45, type: 'horn_left' },
        right: { width: 100, hornOverhang: 25, hornCutoutHeight: 45, type: 'horn_right' }
    };

    var SIDES = ['top', 'right', 'bottom', 'left'];

    var SIDE_LABELS = {
        top: 'Верх',
        right: 'Право',
        bottom: 'Низ',
        left: 'Лево'
    };

    var OPPOSITE_SIDE = {
        top: 'bottom',
        right: 'left',
        bottom: 'top',
        left: 'right'
    };

    var CORNER_RELIEFS = {
        rect:        { id: 'rect',        name: 'Прямой вырез' },
        rect_relief: { id: 'rect_relief', name: 'Прямоугольная разгрузка' },
        round:   { id: 'round',   name: 'Круглая разгрузка' },
        miter45: { id: 'miter45', name: 'Скос 45°' }
    };

    var DEFAULT_CORNER_RELIEF = {
        type: 'rect',
        gap: 0.3,
        radius: 2.0
    };

    KB.core.constants = Object.freeze({
        materialData: Object.freeze(materialData),
        availableDies: Object.freeze(availableDies),
        punchStandardInventory: Object.freeze(punchStandardInventory),
        punchHornSpecs: Object.freeze(punchHornSpecs),
        SIDES: Object.freeze(SIDES),
        SIDE_LABELS: Object.freeze(SIDE_LABELS),
        OPPOSITE_SIDE: Object.freeze(OPPOSITE_SIDE),
        CORNER_RELIEFS: Object.freeze(CORNER_RELIEFS),
        DEFAULT_CORNER_RELIEF: Object.freeze(DEFAULT_CORNER_RELIEF)
    });
})(typeof window !== 'undefined' ? window : globalThis);
