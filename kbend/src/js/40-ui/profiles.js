/* 40-ui: сохранённые детали в localStorage (поддержка 1D-профилей и 3D-коробочек). */
(function (KB) {
    "use strict";

    var S = KB.state;
    var STORAGE_KEY = 'kbend_next_documents_v1';
    var callbacks = {
        getMaterialKey: function () { return 'steel'; },
        getThickness: function () { return 2; },
        getBendLength: function () { return 100; },
        setMode: function () {},
        onApplied: function () {}
    };

    function readProfiles(key) {
        try {
            var profiles = JSON.parse(localStorage.getItem(key));
            return Array.isArray(profiles) ? profiles : null;
        } catch (e) {
            return null;
        }
    }

    function getProfiles() {
        var profiles = readProfiles(STORAGE_KEY);
        if (profiles) return profiles;

        var imported = [];
        for (var key of ['kbend_profiles', 'bender_profiles']) {
            for (var profile of readProfiles(key) || []) {
                if (!profile || typeof profile.name !== 'string' || !profile.name.trim() ||
                    !Array.isArray(profile.segments) || !Array.isArray(profile.bends)) continue;
                var match = imported.find(item => item.name === profile.name);
                if (match && JSON.stringify(match) === JSON.stringify(profile)) continue;
                if (match) {
                    var number = 1;
                    var name;
                    do {
                        name = profile.name + ' · импорт ' + number++;
                    } while (imported.some(item => item.name === name));
                    profile = Object.assign({}, profile, {name: name});
                }
                imported.push(profile);
            }
        }
        if (imported.length) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
            } catch (e) {
                // Legacy records remain readable if the browser blocks writes.
            }
        }
        return imported;
    }

    function saveProfiles(profiles) {
        try{localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));return true}catch{KB.workbench.toast("Не удалось записать библиотеку");return false}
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
            var icon=KB.workbench.previewDoc(p);
            return '<div class="profile-item" data-profile-idx="' + i + '">' +
                '<span class="profile-item-name">' + icon + KB.ui.techCard.escape(p.name) + '</span>' +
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

    async function saveCurrent() {
        var name = document.getElementById('profileName').value.trim();
        if (!name) { KB.workbench.toast('Введите имя детали!'); return; }
        var profile = {
            method:S.method,name: name, links:KB.workbench.getLinks(),
            manualDie:S.manualDie, manualPunch:S.manualPunch, preset:S.activePreset3D,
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
            if (!await KB.workbench.ask('Перезаписать "' + name + '"?')) return;
            profiles[existingIdx] = profile;
        } else {
            profiles.push(profile);
        }
        if(!saveProfiles(profiles))return;
        KB.workbench.saved();
        refreshList();
    }

    function loadSelected() {
        var profiles = getProfiles();
        var name = document.getElementById('profileName').value.trim();
        var profile = profiles.find(function (p) { return p.name === name; });
        if (!profile) { KB.workbench.toast('Деталь не найдена!'); return; }

        S.method=profile.method||"legacy";var mat = profile.material || 'steel';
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
            S.manualDie = profile.manualDie ?? null; S.manualPunch = profile.manualPunch || 'auto'; S.activePreset3D = profile.preset || '';
            callbacks.setMode('box', true);
        } else {
            S.segments = profile.segments.map(function (s) { return { length: s.length }; });
            S.bends = profile.bends.map(function (b) { return { angle: b.angle, direction: b.direction }; });
            S.selectedBendIdx = -1;
            S.manualDie = profile.manualDie ?? null; S.manualPunch = profile.manualPunch || 'auto'; S.activePreset3D = profile.preset || '';
            callbacks.setMode('profile', true);
        }

        if (KB.simulation && KB.simulation.controller) KB.simulation.controller.showFinishedPart(true);
        KB.workbench.loaded(profile);callbacks.onApplied();
    }

    async function deleteSelected() {
        var name = document.getElementById('profileName').value.trim();
        if (!name) { KB.workbench.toast('Выберите деталь для удаления!'); return; }
        var profiles = getProfiles();
        var idx = profiles.findIndex(function (p) { return p.name === name; });
        if (idx < 0) { KB.workbench.toast('Деталь не найдена!'); return; }
        if (!await KB.workbench.ask('Удалить "' + name + '"?')) return;
        profiles.splice(idx, 1);
        if(!saveProfiles(profiles))return;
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
        getProfiles,saveProfiles,init: init,
        refreshList: refreshList,
        saveCurrent: saveCurrent,
        loadSelected: loadSelected,
        deleteSelected: deleteSelected
    });
})(window.KB = window.KB || {});
