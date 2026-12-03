/* 30-three: 3D-сборка наборного сегментного пуансона (секции Durma + рога) и верхней балки. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var THREE = global.THREE;

    function disposeObject(obj) {
        if (!obj) return;
        obj.traverse(function (child) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(function (m) { m.dispose(); });
                } else {
                    child.material.dispose();
                }
            }
        });
    }

    // Строит THREE.Group наборного сегментного пуансона из плана punchPlan.
    // Каждая секция отделена визуальным швом 0.4 мм, рогатые секции выделены оттенком.
    function createSegmentedPunchGroup(punchPlan, punchType, createGooseneckShape, createAcuteShape) {
        var group = new THREE.Group();
        group.name = 'segmentedPunchGroup';

        var shape = (punchType === 'acute') ? createAcuteShape() : createGooseneckShape();
        var segments = (punchPlan && punchPlan.segments && punchPlan.segments.length > 0)
            ? punchPlan.segments
            : [{ width: 100, type: 'std', zStart: -50, zEnd: 50, zCenter: 0 }];

        var seamGap = 0.4;
        var matEven = new THREE.MeshStandardMaterial({
            color: 0x4f627a, metalness: 0.72, roughness: 0.28,
            side: THREE.DoubleSide, transparent: true, opacity: 0.82
        });
        var matOdd = new THREE.MeshStandardMaterial({
            color: 0x5c7391, metalness: 0.72, roughness: 0.30,
            side: THREE.DoubleSide, transparent: true, opacity: 0.82
        });
        var matHorn = new THREE.MeshStandardMaterial({
            color: 0xd97706, metalness: 0.55, roughness: 0.35,
            side: THREE.DoubleSide, transparent: true, opacity: 0.82
        });

        var minZ = Infinity;
        var maxZ = -Infinity;

        for (var i = 0; i < segments.length; i++) {
            var seg = segments[i];
            var segLen = Math.max(2, seg.width - seamGap);
            var geo = new THREE.ExtrudeGeometry(shape, { depth: segLen, bevelEnabled: false });
            geo.translate(0, 0, -segLen * 0.5);

            var isHorn = (seg.type === 'horn_left' || seg.type === 'horn_right');
            var mat = isHorn ? matHorn : ((i % 2 === 0) ? matEven : matOdd);
            var mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(0, 0, seg.zCenter);
            mesh.userData = { type: 'punchSegment', width: seg.width, segType: seg.type };
            group.add(mesh);

            // Тонкая линия контура секции для читаемости швов
            var edgeLine = new THREE.LineSegments(
                new THREE.EdgesGeometry(geo, 35),
                new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.4 })
            );
            edgeLine.position.set(0, 0, seg.zCenter);
            group.add(edgeLine);

            if (seg.zStart < minZ) minZ = seg.zStart;
            if (seg.zEnd > maxZ) maxZ = seg.zEnd;
        }

        // Верхняя балка пресса (сплошная, шире набора секций)
        var ramDepth = Math.max(260, (maxZ - minZ) + 120);
        var ramHeight = 160;
        var ramGeo = new THREE.BoxGeometry(70, ramHeight, ramDepth);
        ramGeo.translate(0, 145 + ramHeight * 0.5, (minZ + maxZ) * 0.5);
        var ramMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b, metalness: 0.8, roughness: 0.3,
            side: THREE.DoubleSide, transparent: true, opacity: 0.85
        });
        var ramMesh = new THREE.Mesh(ramGeo, ramMat);
        ramMesh.name = 'upperRamMesh';
        group.add(ramMesh);

        return group;
    }

    KB.threeTooling = Object.freeze({
        createSegmentedPunchGroup: createSegmentedPunchGroup,
        disposeObject: disposeObject
    });
})(typeof window !== 'undefined' ? window : globalThis);
