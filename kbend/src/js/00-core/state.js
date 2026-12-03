/* 00-core: единое изменяемое состояние приложения (1D-профиль + 3D-дерево коробочки). */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};

    KB.state = {
        // Режим работы: 'profile' (классический 1D-профиль) или 'box' (3D-дерево граней)
        mode: 'profile',

        manualDie: null,
        manualPunch: 'auto',
        currentDPen: 0.0,

        // Состояние 1D-профиля (сохраняется для 100% обратной совместимости)
        segments: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, direction: 1 }],
        selectedBendIdx: -1,

        // Состояние 3D-дерева граней (коробочка / лоток / кассета)
        sheetTree: null,
        selectedFaceId: 'root',
        selectedEdgeSide: null,
        selectedBendId: null,
        activePreset3D: 'box',

        // Оснастка и коллизии
        punchEnabled: false,
        partTurned: false,
        hasCollision: false,
        simObservedCollisionStep: -2,
        simObservedHardCollision: '',

        // Симуляция и решатель
        simCurrentStep: -1,
        simProgress: 1.0,
        simBendFrac: 0.0,
        simSequence: [],
        simSolverResult: null,
        simSolverSignature: '',
        simSolverPending: false,
        simPhaseType: 'finished',
        simPunchPlan: null,

        // Вьюпорт и отображение
        showLabels: false,
        currentView: 'bent',
        foldFactor: 1.0,
        firstDrawDone: false,
        resetViewOnSwitch: true
    };
})(typeof window !== 'undefined' ? window : globalThis);
