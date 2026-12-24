// The renderer: perspective cameras, sun shadows, baked fungal relief, a queue of things to draw. WebGL 2, no libraries.
// Every frame: begin(), then for each camera scene(...) and draw calls, then show().
;(function() {
    'use strict'
    var S = petriShade, STRIDE = 48, WHITE = [1, 1, 1], ZERO = [0, 0, 0], SUN = [-0.52, 0.80, -0.30], TAU = Math.PI * 2

    function unit(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }

    function turn(o) {
        var y = o.yaw || 0, r = o.roll || 0, l = o.lean || 0, cy = Math.cos(y), sy = Math.sin(y), cr = Math.cos(r), sr = Math.sin(r), cl = Math.cos(l), sl = Math.sin(l)
        // Roll around z, then yaw around y, then a lean away from the viewer around x.
        var a = [cr * cy, sr, -cr * sy], b = [-sr * cy, cr, sr * sy], c = [sy, 0, cy]
        return [a, b, c].reduce(function(m, v) { m.push(v[0], v[1] * cl + v[2] * sl, v[2] * cl - v[1] * sl); return m }, [])
    }

    function create(canvas) {
        var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
        if (!gl) throw Error('WebGL 2 недоступен')
        var coarse = matchMedia('(pointer: coarse)').matches, progs = {}, scenes = [], now = null, view = { w: 1, h: 1, ratio: 1 }, bound = null
        // Weak devices lower their own quality: `ratio` caps the pixels, `fur` the number of hair layers.
        var quality = { ratio: coarse ? 1.75 : 2, fur: coarse ? 0.6 : 1 }, slow = 0, stamp = 0

        // ---------- programs ----------
        function shader(type, src) {
            var s = gl.createShader(type)
            gl.shaderSource(s, src); gl.compileShader(s)
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
            return s
        }
        function build(name) {
            var p = gl.createProgram(), u = {}, i, info
            gl.attachShader(p, shader(gl.VERTEX_SHADER, S[name][0]))
            gl.attachShader(p, shader(gl.FRAGMENT_SHADER, S[name][1]))
            ;['aP', 'aN', 'aC', 'aM', 'aQ', 'aK'].forEach(function(a, n) { gl.bindAttribLocation(p, n < 4 ? n : n - 3, a) })
            gl.linkProgram(p)
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getProgramInfoLog(p))
            for (i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { info = gl.getActiveUniform(p, i); u[info.name] = { at: gl.getUniformLocation(p, info.name), type: info.type } }
            progs[name] = { p: p, u: u }
            gl.useProgram(p)
            Object.keys({ uShade: 0, uInk: 1, uOwn: 2, uRelief: 3, uCoat: 4, uHair: 5, uGlyph: 6 }).forEach(function(n, k) { if (u[n]) gl.uniform1i(u[n].at, k) })
        }
        function use(name) { if (bound !== progs[name]) { bound = progs[name]; gl.useProgram(bound.p) } return bound }
        function set(name, v) {
            var u = bound.u[name] || bound.u[name + '[0]']
            if (!u || v === undefined) return
            if (u.type === gl.FLOAT) gl.uniform1f(u.at, v)
            else if (u.type === gl.INT) gl.uniform1i(u.at, v)
            else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, v)
            else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, v)
            else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, v)
            else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.at, false, v)
            else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v)
        }

        // ---------- meshes ----------
        // geo.data: position, normal, colour, material (fuzz, gloss, glow), twelve numbers for a vertex.
        function mesh(geo) {
            var vao = gl.createVertexArray(), buffer = gl.createBuffer()
            gl.bindVertexArray(vao)
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.data), gl.STATIC_DRAW)
            for (var i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, STRIDE, i * 12) }
            // Velvet triangles stand first: hair layers repeat only them.
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array((geo.fur || []).concat(geo.index)), gl.STATIC_DRAW)
            gl.bindVertexArray(null)
            return { vao: vao, count: geo.index.length + (geo.fur || []).length, fur: (geo.fur || []).length }
        }
        // A round sheet of rings, dense enough to be lifted by the relief of a colony.
        function sheet(rings, parts) {
            return mesh(new petriClay.Clay().net(rings, parts, function(i, j) { var r = i / rings, a = j / parts * TAU; this.push([Math.cos(a) * r, 0, Math.sin(a) * r], [0, 1, 0], WHITE) }))
        }

        // ---------- textures ----------
        function options(kind, min, mag, wrap) {
            gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, mag)
            gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap)
        }
        function texture() { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); options(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); return t }
        function upload(t, n, pixels) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels) }
        // Relief of the four kinds of colonies is computed once on the video card.
        function bake() {
            var n = 512, levels = 9, quad = mesh(new petriClay.Clay().net(1, 1, function(i, j) { this.push([i * 2 - 1, j * 2 - 1, 0], ZERO, WHITE) }))
            var out = [0, 1].map(function(k) {
                var t = gl.createTexture()
                gl.activeTexture(gl.TEXTURE3 + k); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
                gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, n, n, 4)
                options(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
                return t
            }), fb = gl.createFramebuffer()
            gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
            gl.viewport(0, 0, n, n)
            gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
            use('bake')
            gl.bindVertexArray(quad.vao)
            for (var kind = 0; kind < 4; kind++) {
                out.forEach(function(t, k) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, t, 0, kind) })
                gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
                set('uKind', kind)
                gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0)
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
            gl.deleteFramebuffer(fb)
            out.forEach(function(t, k) { gl.activeTexture(gl.TEXTURE3 + k); gl.generateMipmap(gl.TEXTURE_2D_ARRAY) })
            // Hair: random dots, brighter in the middle, the same at opposite edges.
            var m = 256, hair = new Uint8Array(m * m * 4), seed = 7
            function next() { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
            for (var i = 0; i < 5200; i++) {
                var x = next() * m, y = next() * m, r = 1.1 + next() * 1.5, high = 90 + next() * 165
                for (var b = -3; b <= 3; b++) for (var a = -3; a <= 3; a++) {
                    var px = Math.floor(x) + a, py = Math.floor(y) + b, d = Math.hypot(px + 0.5 - x, py + 0.5 - y) / r, at = (((py % m) + m) % m * m + ((px % m) + m) % m) * 4
                    if (d < 1) hair[at] = Math.max(hair[at], high * (1 - d * d * 0.7))
                }
            }
            gl.activeTexture(gl.TEXTURE5)
            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, m, m, 0, gl.RGBA, gl.UNSIGNED_BYTE, hair)
            gl.generateMipmap(gl.TEXTURE_2D)
            options(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT)
        }
        // Digits for the number plates, drawn once with the font of the game.
        var glyphs = {}, SIGNS = '0123456789?♥+'
        function lettering() {
            var c = document.createElement('canvas'), x = c.getContext('2d'), size = 116
            c.width = 1024; c.height = 256
            x.font = '400 ' + size + 'px Russo, sans-serif'
            x.textBaseline = 'middle'; x.fillStyle = '#fff'
            var px = 6, py = 64
            SIGNS.split('').forEach(function(s) {
                var w = x.measureText(s).width
                if (px + w + 12 > 1024) { px = 6; py += 128 }
                x.fillText(s, px, py + 4)
                glyphs[s] = { u: (px - 4) / 1024, v: (py - 62) / 256, w: (w + 8) / 1024, h: 124 / 256, wide: (w + 8) / size, step: w / size }
                px += w + 14
            })
            gl.activeTexture(gl.TEXTURE6)
            gl.bindTexture(gl.TEXTURE_2D, lettering.tex || (lettering.tex = gl.createTexture()))
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
            gl.generateMipmap(gl.TEXTURE_2D)
            options(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
        }

        // ---------- shadow maps ----------
        function shade(n) {
            var t = gl.createTexture(), fb = gl.createFramebuffer()
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t)
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n)
            options(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
            gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0)
            gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
            return { tex: t, fb: fb, n: n }
        }

        // ---------- cameras ----------
        // cam: target on the table, pitch, px (pixels of one unit at the target), x and y (where the target stands on screen), lens.
        function look(cam) {
            var s = Math.sin(cam.pitch), c = Math.cos(cam.pitch), dist = view.h / cam.px * (cam.lens || 1.55), f = cam.px * dist, t = cam.target
            var eye = [t[0], t[1] + s * dist, t[2] + c * dist], near = dist * 0.25, far = dist * 3, w = view.w, h = view.h
            var up = [0, c, -s], back = [0, s, c], a = 2 * f / w, b = 2 * f / h, sx = 1 - 2 * cam.x / w, sy = 2 * cam.y / h - 1, d = -(far + near) / (far - near), e = -2 * far * near / (far - near)
            // Rows of the product of projection and view.
            var tx = -eye[0], ty = -dot(up, eye), tz = -dot(back, eye)
            var m = new Float32Array([a, b * 0, 0, 0, sx * back[1], b * up[1] + sy * back[1], d * back[1], -back[1], sx * back[2], b * up[2] + sy * back[2], d * back[2], -back[2], a * tx + sx * tz, b * ty + sy * tz, d * tz + e, -tz])
            return { cam: cam, m: m, eye: eye, f: f, up: up, back: back, dist: dist }
        }
        function sunView(at, radius, texels) {
            var l = unit(SUN), right = unit(cross([0, 0, 1], l)), up = cross(l, right), step = radius * 2 / texels, x = Math.round(dot(right, at) / step) * step, y = Math.round(dot(up, at) / step) * step, z = dot(l, at), r = radius, d = radius + 6
            return new Float32Array([right[0] / r, up[0] / r, -l[0] / d, 0, right[1] / r, up[1] / r, -l[1] / d, 0, right[2] / r, up[2] / r, -l[2] / d, 0, -x / r, -y / r, z / d, 1])
        }

        // ---------- the queue ----------
        function begin() {
            var rect = canvas.getBoundingClientRect(), t = performance.now()
            // A long row of slow frames means the device is weak.
            if (stamp && t - stamp < 200) { slow = t - stamp > 27 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45 && quality.ratio > 1) { quality.ratio = Math.max(1, quality.ratio - 0.35); quality.fur *= 0.7; slow = 0 } }
            stamp = t
            var ratio = Math.min(devicePixelRatio || 1, quality.ratio), w = Math.max(1, Math.round(rect.width * ratio)), h = Math.max(1, Math.round(rect.height * ratio))
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
            view = { w: rect.width || 1, h: rect.height || 1, ratio: ratio }
            scenes = []
        }
        // `cast` is the part of the table that gets shadows: { at, radius, map }. A scene may borrow the sun of another one: { like }.
        var DARKLESS = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 9, 0, 1])
        // The colour of the lamp over the table. A scene with its own `mood` is lit by another one.
        var mood = [1, 1, 1]
        function scene(cam, cast) {
            now = look(cam)
            now.cast = cast; now.solid = []; now.colonies = []; now.marks = []; now.bodies = []; now.glass = []; now.over = []; now.plates = []
            now.map = maps[cast.like ? cast.like.cast.map : cast.map || 'dish']
            now.sun = cast.like ? cast.like.sun : cast.map ? sunView(cast.at, cast.radius, now.map.n) : DARKLESS
            scenes.push(now)
            return now
        }
        function form(o) { var s = o.scale === undefined ? 1 : o.scale, k = o.stretch || WHITE; return [s * k[0], s * k[1], s * k[2]] }
        function body(m, o) { o.mesh = m; (o.alpha < 1 || o.over ? now.over : now.bodies).push(o) }
        function colony(o) { now.colonies.push(o) }
        function agar(o) { o.kind = 'agar'; now.solid.push(o) }
        function steel(o) { o.kind = 'steel'; now.solid.push(o) }
        function glass(m, o) { o.mesh = m; now.glass.push(o) }
        function mark(m, o) { o.mesh = m; (o.over ? now.over : now.marks).push(o); o.kind = 'mark' }
        // Flat signs that always face the eye. `lift` puts one a little nearer than another.
        function signs(x, y, z) {
            var up = now.up, bx = now.back, d = now.plates
            function corner(px, py, a, b, c, e, k, lift) { d.push(x + px, y + up[1] * py + bx[1] * lift, z + up[2] * py + bx[2] * lift, a, b, c, e, k[0], k[1], k[2], k[3]) }
            return function(x0, y0, x1, y1, u0, v0, u1, v1, e, f, k, lift) {
                corner(x0, y0, u0, v0, e, f, k, lift); corner(x1, y0, u1, v0, e, f, k, lift); corner(x1, y1, u1, v1, e, f, k, lift)
                corner(x0, y0, u0, v0, e, f, k, lift); corner(x1, y1, u1, v1, e, f, k, lift); corner(x0, y1, u0, v1, e, f, k, lift)
            }
        }
        // A porcelain plate with a number. px is the smallest height on screen; the plate and the ink are greys or [r, g, b].
        function plate(text, x, y, z, high, px, colour, ink) {
            var one = Math.max(high, px * 1.36 / now.cam.px), h = one / 2, wide = 0, quad = signs(x, y, z), i
            text = String(text)
            var clay = colour.length ? colour : [colour, colour, colour * 1.01]
            for (i = 0; i < text.length; i++) wide += glyphs[text[i]] ? glyphs[text[i]].step : 0.3
            var size = one * 0.74, half = Math.max(h, wide * size / 2 + h * 0.5), ratio = half / h
            quad(-half - h * 0.12, -h * 1.12, half + h * 0.12, h * 1.12, -(ratio + 0.12) / 1.12, -1, (ratio + 0.12) / 1.12, 1, ratio / 1.12, 1 / 1.12, [2, ink, ink, ink], 0)
            quad(-half, -h, half, h, -ratio, -1, ratio, 1, ratio, 1, [1].concat(clay), 0.004)
            var at = -wide * size / 2
            for (i = 0; i < text.length; i++) {
                var g = glyphs[text[i]]
                if (!g) continue
                quad(at - size * 0.03, -size * 0.53, at + g.wide * size - size * 0.03, size * 0.53, g.u, g.v + g.h, g.u + g.w, g.v, 0, 0, [0, text[i] === '♥' ? 0.62 : ink, 0, 0], 0.008)
                at += g.step * size
            }
        }
        // A bar of health, `share` of it full.
        function bar(x, y, z, wide, px, share, colour) {
            var h = px / 2 / now.cam.px, w = Math.max(wide / 2, h * 2), pad = h * 0.34, quad = signs(x, y, z), k = h - pad, long = Math.max(k * 2, (w - pad) * 2 * Math.max(0, Math.min(1, share))), n = long / 2 / k
            quad(-w, -h, w, h, -w / h, -1, w / h, 1, w / h, 1, [1, 0.10, 0.11, 0.14], 0)
            if (share > 0) quad(-w + pad, -k, -w + pad + long, k, -n, -1, n, 1, n, 1, [1].concat(colour), 0.004)
        }

        function common(s, name) {
            var p = use(name)
            if (p.scene === s) return
            p.scene = s
            set('uView', s.m); set('uSun', s.sun); set('uEye', s.eye); set('uTexel', 1 / s.map.n); set('uTime', stamp / 1000 % 3600); set('uMood', s.mood || mood)
        }
        function furOf(o, s) {
            if (!o.fur || quality.fur < 0.3) return 1
            var size = form(o)[0] * s.cam.px * view.ratio
            return size < 34 ? 1 : Math.round(Math.min(12, size / 9) * quality.fur) || 1
        }
        function put(o, layers) {
            set('uTurn', turn(o)); set('uPos', o.pos || ZERO); set('uForm', form(o))
            gl.bindVertexArray(o.mesh.vao)
            gl.drawElements(gl.TRIANGLES, o.mesh.count, gl.UNSIGNED_INT, 0)
            if (layers < 2 || !o.mesh.fur) return
            set('uFirst', 1)
            gl.drawElementsInstanced(gl.TRIANGLES, o.mesh.fur, gl.UNSIGNED_INT, 0, layers - 1)
            set('uFirst', 0)
        }
        function layersOf(o, s) { return Math.max(1, Math.round(Math.min(o.coat || 10, o.grow[0] * s.cam.px * view.ratio / 8) * quality.fur)) }

        function shadows(s) {
            var map = s.map
            if (!s.cast.map) return
            gl.bindFramebuffer(gl.FRAMEBUFFER, map.fb)
            gl.viewport(0, 0, map.n, map.n)
            gl.clear(gl.DEPTH_BUFFER_BIT)
            use('castBody'); bound.scene = null
            set('uView', s.sun); set('uLayers', 1); set('uFur', 0)
            s.bodies.forEach(function(o) { if (!o.ghost) put(o, 1) })
            use('castColony'); bound.scene = null
            set('uView', s.sun); set('uLayers', 1)
            s.colonies.forEach(function(o) { set('uPos', o.pos); set('uGrow', o.grow); set('uKind', o.kind); gl.bindVertexArray(low.vao); gl.drawElements(gl.TRIANGLES, low.count, gl.UNSIGNED_INT, 0) })
        }
        function paint(s, first) {
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.map.tex)
            if (!first) gl.clear(gl.DEPTH_BUFFER_BIT)
            gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true)
            gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST)
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            s.marks.forEach(function(o) { if (o.under) marks(s, o) })
            gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST)
            s.solid.forEach(function(o) {
                common(s, o.kind)
                if (o.ink) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.ink) }
                if (o.own) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, o.own) }
                Object.keys(o.set).forEach(function(k) { set(k, o.set[k]) })
                set('uPos', o.pos)
                gl.bindVertexArray(flat.vao); gl.drawElements(gl.TRIANGLES, flat.count, gl.UNSIGNED_INT, 0)
            })
            gl.enable(gl.BLEND)
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            s.colonies.forEach(function(o) {
                common(s, 'colony')
                var n = layersOf(o, s), m = o.grow[0] * s.cam.px * view.ratio > 60 ? high : low
                set('uPos', o.pos); set('uGrow', o.grow); set('uKind', o.kind); set('uLayers', n); set('uAlpha', o.alpha); set('uFlash', o.flash || 0)
                set('uHeart', o.heart); set('uBody', o.body); set('uPale', o.pale)
                gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, n)
            })
            // Contact shade lies on whatever is below, so it ignores depth.
            gl.disable(gl.DEPTH_TEST)
            s.marks.forEach(function(o) { if (!o.under) marks(s, o) })
            gl.enable(gl.DEPTH_TEST)
            gl.disable(gl.BLEND)
            s.bodies.forEach(function(o) { skin(s, o) })
            gl.enable(gl.BLEND)
            gl.depthMask(false)
            gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            gl.enable(gl.CULL_FACE)
            s.glass.forEach(function(o) {
                common(s, 'glass')
                set('uMul', o.mul || WHITE); set('uAlpha', o.alpha === undefined ? 1 : o.alpha); set('uWet', o.wet || 0); set('uFrost', o.frost || 0); set('uLip', o.lip || 0)
                gl.cullFace(o.flip ? gl.BACK : gl.FRONT); put(o, 1)
                gl.cullFace(o.flip ? gl.FRONT : gl.BACK); put(o, 1)
            })
            gl.disable(gl.CULL_FACE)
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            if (s.plates.length) {
                // Numbers are for reading: nothing may cover them.
                gl.disable(gl.DEPTH_TEST)
                common(s, 'plate')
                gl.bindVertexArray(plates.vao); gl.bindBuffer(gl.ARRAY_BUFFER, plates.buffer)
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.plates), gl.DYNAMIC_DRAW)
                gl.drawArrays(gl.TRIANGLES, 0, s.plates.length / 11)
                gl.enable(gl.DEPTH_TEST)
            }
            s.over.forEach(function(o) { if (o.kind === 'mark') marks(s, o); else { gl.depthMask(true); skin(s, o); gl.depthMask(false) } })
            gl.depthMask(true)
        }
        function marks(s, o) { common(s, 'mark'); set('uMul', o.mul || WHITE); set('uAlpha', o.alpha); set('uSoft', o.soft ? 1 : 0); put(o, 1) }
        function skin(s, o) {
            var n = furOf(o, s)
            common(s, 'body')
            set('uMul', o.mul || WHITE); set('uAlpha', o.alpha === undefined ? 1 : o.alpha); set('uFlash', o.flash || 0); set('uDim', o.dim || 1)
            set('uFine', form(o)[0] * s.cam.px * view.ratio > 60 ? 1 : 0); set('uLayers', n); set('uFur', o.fur || 0); set('uGrain', form(o)[0] * s.cam.px * view.ratio > 260 || o.over ? 95 : 46)
            put(o, n)
        }
        function show() {
            gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true)
            scenes.forEach(shadows)
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.clearColor(0.55, 0.57, 0.59, 1)
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
            scenes.forEach(function(s, i) { paint(s, !i) })
        }

        // ---------- screen and table ----------
        function project(s, p) {
            var e = s.eye, d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], z = -dot(s.back, d)
            return { x: s.cam.x + s.f * d[0] / z, y: s.cam.y - s.f * dot(s.up, d) / z, z: z }
        }
        // The point under a pixel at the given height; `along` instead gives the point at that distance from the eye.
        function ground(s, px, py, height, along) {
            var a = (px - s.cam.x) / s.f, b = (s.cam.y - py) / s.f, d = [a, s.up[1] * b - s.back[1], s.up[2] * b - s.back[2]], k = along ? along : (height - s.eye[1]) / d[1]
            return { x: s.eye[0] + d[0] * k, y: s.eye[1] + d[1] * k, z: s.eye[2] + d[2] * k }
        }

        ;['bake', 'steel', 'agar', 'colony', 'body', 'glass', 'mark', 'plate', 'castBody', 'castColony'].forEach(build)
        var maps = { field: shade(coarse ? 1536 : 2048), dish: shade(1024) }, high = sheet(22, 56), low = sheet(9, 28), flat = sheet(1, 72), plates = { vao: gl.createVertexArray(), buffer: gl.createBuffer() }
        gl.bindVertexArray(plates.vao); gl.bindBuffer(gl.ARRAY_BUFFER, plates.buffer)
        ;[[0, 3, 0], [1, 4, 12], [2, 4, 28]].forEach(function(a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 44, a[2]) })
        gl.bindVertexArray(null)
        bake()
        lettering()
        document.fonts.load('400 60px Russo').then(lettering, function() {})

        return {
            begin: begin, scene: scene, mood: function(c) { mood = c }, on: function(s) { now = s }, show: show, mesh: mesh, texture: texture, upload: upload,
            body: body, colony: colony, agar: agar, steel: steel, glass: glass, mark: mark, plate: plate, bar: bar,
            project: project, ground: ground, quality: quality,
            size: function() { return view },
            glOn: function() { return !gl.isContextLost() },
            dispose: function() { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext() }
        }
    }

    window.petriGL = { create: create, turn: turn }
})()
