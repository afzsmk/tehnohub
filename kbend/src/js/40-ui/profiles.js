/* 40-ui: сохранённые детали в localStorage (поддержка 1D-профилей и 3D-коробочек). */
(function (KB) {
    "use strict";

    var S = KB.state;
    var STORAGE_KEY = 'kbend_profiles';
    var callbacks = {
        getMaterialKey: function () { return 'steel'; },
        getThickness: function () { return 2; },
        getBendLength: function () { return 100; },
        setMode: function () {},
        onApplied: function () {}
    };

    function getProfiles() {
        try {
            var data = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('bender_profiles');
            return JSON.parse(data) || [];
        } catch (e) {
            return [];
        }
    }

    function saveProfiles(profiles) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
    }

    function refreshList() {
        var profiles = getProfiles();
        var list = document.getElementById('profilesList');
        if (!list) return;
        if (profiles.length === 0) {
            list.innerHTML = '<div style="font-size:0.75rem; color:#5c6e82; padding:0.3rem;">Нет сохранённых деталей</div>';
            return;
        }
        list.innerHTML = profiles.map(function (p, i) {
            var date = p.savedAt ? new Date(p.savedAt).toLocaleDateString('ru-RU') : '';
            var icon = p.mode === 'box' ? '📦 ' : '';
            return '<div class="profile-item" data-profile-idx="' + i + '">' +
                '<span class="profile-item-name">' + icon + p.name + '</span>' +
                '<span class="profile-item-date">' + date + '</span>' +
            '</div>';
        }).join('');

        list.querySelectorAll('.profile-item').forEach(function (el) {
            el.addEventListener('click', function () {
                var idx = parseInt(el.dataset.profileIdx, 10);
                document.getElementById('profileName').value = profiles[idx].name;
                document.querySelectorAll('.profile-item').forEach(function (e) { e.classList.remove('selected'); });
                el.classList.add('selected');
            });
        });
    }

    function deepCopySegments() {
        return S.segments.map(function (s) { return { length: s.length }; });
    }

    function deepCopyBends() {
        return S.bends.map(function (b) { return { angle: b.angle, direction: b.direction }; });
    }

    function saveCurrent() {
        var name = document.getElementById('profileName').value.trim();
        if (!name) { alert('Введите имя детали!'); return; }
        var profile = {
            name: name,
            mode: S.mode || 'profile',
            material: callbacks.getMaterialKey(),
            thickness: callbacks.getThickness(),
            bendLength: callbacks.getBendLength(),
            segments: deepCopySegments(),
            bends: deepCopyBends(),
            sheetTree: (S.mode === 'box' && S.sheetTree) ? KB.model.tree.cloneTree(S.sheetTree) : null,
            savedAt: new Date().toISOString()
        };
        var profiles = getProfiles();
        var existingIdx = profiles.findIndex(function (p) { return p.name === name; });
        if (existingIdx >= 0) {
            if (!confirm('Перезаписать "' + name + '"?')) return;
            profiles[existingIdx] = profile;
        } else {
            profiles.push(profile);
        }
        saveProfiles(profiles);
        refreshList();
    }

    function loadSelected() {
        var profiles = getProfiles();
        var name = document.getElementById('profileName').value.trim();
        var profile = profiles.find(function (p) { return p.name === name; });
        if (!profile) { alert('Деталь не найдена!'); return; }

        var mat = profile.material || 'steel';
        document.getElementById('material').value = mat;
        document.querySelectorAll('#materialPresets .mat-btn').forEach(function (b) {
            b.classList.toggle('active-preset', b.dataset.material === mat);
        });

        document.getElementById('thickness').value = profile.thickness || 2;
        document.getElementById('thicknessSlider').value = profile.thickness || 2;
        document.getElementById('bendLength').value = profile.bendLength || 100;
        document.getElementById('bendLengthSlider').value = profile.bendLength || 100;

        if (profile.mode === 'box' && profile.sheetTree) {
            S.sheetTree = KB.model.tree.cloneTree(profile.sheetTree);
            KB.model.tree.reindexTree(S.sheetTree);
            S.selectedFaceId = 'root';
            S.selectedBendIdx = -1;
            S.manualDie = null;
            callbacks.setMode('box', true);
        } else {
            S.segments = profile.segments.map(function (s) { return { length: s.length }; });
            S.bends = profile.bends.map(function (b) { return { angle: b.angle, direction: b.direction }; });
            S.selectedBendIdx = -1;
            S.manualDie = null;
            callbacks.setMode('profile', true);
        }

        if (KB.simulation && KB.simulation.controller) KB.simulation.controller.showFinishedPart(true);
        callbacks.onApplied();
    }

    function deleteSelected() {
        var name = document.getElementById('profileName').value.trim();
        if (!name) { alert('Выберите деталь для удаления!'); return; }
        var profiles = getProfiles();
        var idx = profiles.findIndex(function (p) { return p.name === name; });
        if (idx < 0) { alert('Деталь не найдена!'); return; }
        if (!confirm('Удалить "' + name + '"?')) return;
        profiles.splice(idx, 1);
        saveProfiles(profiles);
        document.getElementById('profileName').value = '';
        refreshList();
    }

    function init(options) {
        options = options || {};
        if (options.getMaterialKey) callbacks.getMaterialKey = options.getMaterialKey;
        if (options.getThickness) callbacks.getThickness = options.getThickness;
        if (options.getBendLength) callbacks.getBendLength = options.getBendLength;
        if (options.setMode) callbacks.setMode = options.setMode;
        if (options.onApplied) callbacks.onApplied = options.onApplied;

        var saveBtn = document.getElementById('saveBtn');
        var loadBtn = document.getElementById('loadBtn');
        var deleteBtn = document.getElementById('deleteBtn');
        if (saveBtn) saveBtn.addEventListener('click', saveCurrent);
        if (loadBtn) loadBtn.addEventListener('click', loadSelected);
        if (deleteBtn) deleteBtn.addEventListener('click', deleteSelected);
        refreshList();
    }

    KB.ui = KB.ui || {};
    KB.ui.profiles = Object.freeze({
        init: init,
        refreshList: refreshList,
        saveCurrent: saveCurrent,
        loadSelected: loadSelected,
        deleteSelected: deleteSelected
    });
})(window.KB = window.KB || {});
