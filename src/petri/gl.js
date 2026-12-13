// Laboratory renderer: smooth light, glass, soft shadows and colour that creeps across agar.
// Vertex layout: position(3) normal(3) colour(3), the same as lowPolyGL.Geometry.
;(function() {
    'use strict'

    var VS = [
        'precision highp float;',
        'attribute vec3 aP,aN,aC;',
        'uniform vec3 uRight,uUp,uEye,uTarget,uPos,uStretch;uniform vec2 uExtent;',
        'uniform float uScale,uYaw,uLean,uRoll,uOutline;',
        'varying vec3 vN,vC,vL;',
        'vec3 spin(vec3 p){float c=cos(uRoll),s=sin(uRoll);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);',
        'c=cos(uYaw);s=sin(uYaw);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);',
        'c=cos(uLean);s=sin(uLean);p.yz=vec2(p.y*c+p.z*s,p.z*c-p.y*s);return p;}',
        'void main(){vL=aP;vC=aC;vN=spin(aN/uStretch);vec3 p=spin((aP+aN*uOutline)*uStretch)*uScale+uPos-uTarget;',
        'gl_Position=vec4(dot(p,uRight)/uExtent.x,dot(p,uUp)/uExtent.y,-dot(p,uEye)/40.0,1.0);}'
    ].join('\n')

    var FS = [
        'precision highp float;',
        'uniform int uMode;uniform sampler2D uTex;uniform vec3 uMul,uEye,uFromA,uFromB,uToA,uToB;uniform float uAlpha,uSat,uFlash,uSpread,uSeed,uRadius,uVeins;',
        'varying vec3 vN,vC,vL;',
        'vec3 lit(vec3 c,float gloss){vec3 n=normalize(vN);vec3 l=normalize(vec3(-.45,.9,.4));float d=dot(n,l)*.5+.5;',
        'float s=pow(max(0.,dot(n,normalize(l+uEye))),48.)*gloss;float rim=pow(1.-abs(dot(n,uEye)),3.);',
        'vec3 shade=mix(c*c*.62+c*.12,c*1.06,smoothstep(.12,.82,d));return shade+s+rim*.16*(c+.25);}',
        'float veins(vec2 p,float r){float a=atan(p.y,p.x);float w=sin(r*9.+uSeed*3.)*.35+sin(r*19.+uSeed)*.12;',
        'float x=abs(fract((a+w)*1.11+uSeed)-.5);float y=abs(fract((a-w*1.4)*2.07+uSeed*1.7)-.5);',
        'return max(smoothstep(.05,.0,x*r),smoothstep(.028,.0,y*r)*step(.34,r)*.7);}',
        'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
        'float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
        'void main(){',
        // Liquid agar: pigment from the solver, lit as a wet surface.
        'if(uMode==5){vec2 q=vL.xz/uRadius*.5+.5;float e=1./96.;vec4 d=texture2D(uTex,q);',
        'vec4 dx=texture2D(uTex,q+vec2(e,0.))-texture2D(uTex,q-vec2(e,0.));vec4 dy=texture2D(uTex,q+vec2(0.,e))-texture2D(uTex,q-vec2(0.,e));',
        'vec4 lw=vec4(.5,.6,.4,1.2);vec3 n=normalize(vec3(-dot(dx,lw),1.15,-dot(dy,lw)));',
        'vec3 agar=vec3(.975,.98,.978);float a=smoothstep(.03,.75,d.a);',
        'float deep=grain(vL.xz*1.1+d.rg*3.);vec3 c=mix(agar,d.rgb*mix(.78,1.08,deep),a*.94);',
        'c*=mix(1.,mix(.84,1.08,smoothstep(.35,1.,dot(n,normalize(vec3(-.45,.9,.4))))),a);',
        'c+=pow(max(0.,dot(n,normalize(vec3(-.35,1.,.42)))),70.)*.16*a;float rim=length(vL.xz)/uRadius;c*=1.-smoothstep(.9,1.,rim)*.06;',
        'gl_FragColor=vec4(c,1.);return;}',
        // Fungal colony: woolly white margin, radial folds, darker old heart.
        'if(uMode==6){float r=length(vL.xz),an=atan(vL.z,vL.x);vec2 w=vL.xz*5.+uSeed*9.;float f=grain(w)*.6+grain(w*2.7)*.4;',
        'float lobes=sin(an*5.+uSeed*6.)*.05+sin(an*9.-uSeed*4.)*.035;float edge=uSpread*(.82+lobes)+(f-.5)*.22;',
        'float body=smoothstep(edge,edge-.16,r);if(body<.02)discard;float k=r/max(.05,edge);',
        'float fold=sin(an*(15.+floor(uSeed*5.))+sin(r*9.+uSeed*5.)*1.1)*.5+.5;fold=mix(.5,fold,smoothstep(.16,.5,k)*(1.-smoothstep(.72,.95,k)));',
        'vec3 c=mix(uToA,uToB,smoothstep(.1,.8,k+f*.25-.1));c*=.74+fold*.36+f*.2;c=mix(c*.66,c,smoothstep(.0,.3,k));',
        'c=mix(c,uFromA,smoothstep(.6,.96,k+f*.18-.08));float hair=grain(vec2(an*26.,r*5.+uSeed));',
        'float alpha=body*mix(1.,.3+hair*.75,smoothstep(.74,1.,k));gl_FragColor=vec4(c+uFlash,alpha*uAlpha);return;}',
        'if(uMode==2){float q=length(vL.xz);gl_FragColor=vec4(uMul,uAlpha*smoothstep(1.,.15,q));return;}',
        'if(uMode==3){vec3 n=normalize(vN);float f=pow(1.-abs(dot(n,uEye)),2.);float s=pow(max(0.,dot(n,normalize(vec3(-.45,.9,.4)+uEye))),30.);',
        'gl_FragColor=vec4(mix(uMul,vec3(1.),s),clamp(uAlpha*(.35+f)+s*.6,0.,1.));return;}',
        'if(uMode==4){gl_FragColor=vec4(uMul,uAlpha);return;}',
        'if(uMode==1){float r=length(vL.xz)/uRadius;float g=clamp(vL.z/uRadius*.55+.5,0.,1.);',
        'float edge=uSpread*1.45+sin(atan(vL.z,vL.x)*7.+uSeed*6.)*.07+sin(atan(vL.z,vL.x)*13.-uSeed)*.04;',
        'float k=smoothstep(0.,.07,edge-r);vec3 from=mix(uFromA,uFromB,g),to=mix(uToA,uToB,g);vec3 c=mix(from,to,k);',
        'float v=veins(vL.xz,r)*uVeins*k;c=mix(c,mix(c,vec3(1.),.62),v);',
        'c+=smoothstep(.1,.0,abs(edge-r))*step(.02,uSpread)*step(uSpread,.98)*.35;',
        'gl_FragColor=vec4(lit(c*vC,.12)+uFlash,1.);return;}',
        'vec3 c=vC*uMul;float y=dot(c,vec3(.3,.59,.11));c=mix(vec3(y*.35+.45),c,uSat);',
        'gl_FragColor=vec4(mix(lit(c,.32),vec3(1.),uFlash),uAlpha);}'
    ].join('\n')

    function create(canvas) {
        var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false })
        if (!gl) throw Error('WebGL недоступен')
        function shader(type, src) {
            var s = gl.createShader(type)
            gl.shaderSource(s, src)
            gl.compileShader(s)
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
            return s
        }
        var program = gl.createProgram()
        gl.attachShader(program, shader(gl.VERTEX_SHADER, VS))
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FS))
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
        gl.useProgram(program)
        gl.enable(gl.DEPTH_TEST)
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

        var U = {}, A = ['aP', 'aN', 'aC'].map(function(n) { return gl.getAttribLocation(program, n) })
        ;['Right', 'Up', 'Eye', 'Target', 'Pos', 'Stretch', 'Extent', 'Scale', 'Yaw', 'Lean', 'Roll', 'Outline', 'Mode', 'Mul', 'FromA', 'FromB',
            'Tex', 'ToA', 'ToB', 'Alpha', 'Sat', 'Flash', 'Spread', 'Seed', 'Radius', 'Veins'].forEach(function(n) { U[n] = gl.getUniformLocation(program, 'u' + n) })
        var camera = { pitch: 0.92, zoom: 10, target: [0, 0, 0] }, view = { w: 1, h: 1, ex: 1, ey: 1 }, WHITE = [1, 1, 1], ZERO = [0, 0, 0]

        function begin() {
            var rect = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2)
            var w = Math.max(1, Math.round(rect.width * ratio)), h = Math.max(1, Math.round(rect.height * ratio))
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
            view = { w: rect.width || 1, h: rect.height || 1, ex: camera.zoom, ey: camera.zoom * h / w }
            gl.viewport(0, 0, w, h)
            gl.clearColor(0, 0, 0, 0)
            gl.depthMask(true)   // glass turns depth writing off, and then clear() would silently keep the old depth
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
            var c = Math.cos(camera.pitch), s = Math.sin(camera.pitch)
            gl.uniform3f(U.Right, 1, 0, 0)
            gl.uniform3f(U.Up, 0, c, -s)
            gl.uniform3f(U.Eye, 0, s, c)
            gl.uniform3fv(U.Target, camera.target)
            gl.uniform2f(U.Extent, view.ex, view.ey)
        }

        function mesh(geo) {
            var buffer = gl.createBuffer()
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.data), gl.STATIC_DRAW)
            return { buffer: buffer, count: geo.data.length / 9 }
        }

        function draw(m, o) {
            gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer)
            A.forEach(function(a, i) {
                gl.enableVertexAttribArray(a)
                gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, i * 12)
            })
            var mode = o.mode || 0
            gl.uniform1i(U.Mode, mode)
            gl.uniform3fv(U.Pos, o.pos || ZERO)
            gl.uniform3fv(U.Stretch, o.stretch || WHITE)
            gl.uniform1f(U.Scale, o.scale === undefined ? 1 : o.scale)
            gl.uniform1f(U.Yaw, o.yaw || 0)
            gl.uniform1f(U.Lean, o.lean || 0)
            gl.uniform1f(U.Roll, o.roll || 0)
            gl.uniform1f(U.Outline, o.outline || 0)
            gl.uniform3fv(U.Mul, o.mul || WHITE)
            gl.uniform1f(U.Alpha, o.alpha === undefined ? 1 : o.alpha)
            gl.uniform1f(U.Sat, o.sat === undefined ? 1 : o.sat)
            gl.uniform1f(U.Flash, o.flash || 0)
            if (o.tex) gl.bindTexture(gl.TEXTURE_2D, o.tex)
            if (mode === 5) gl.uniform1f(U.Radius, o.radius)
            if (mode === 1 || mode === 6) {
                gl.uniform3fv(U.FromA, o.from[0]); gl.uniform3fv(U.FromB, o.from[1])
                gl.uniform3fv(U.ToA, o.to[0]); gl.uniform3fv(U.ToB, o.to[1])
                gl.uniform1f(U.Spread, o.spread); gl.uniform1f(U.Seed, o.seed)
                gl.uniform1f(U.Radius, o.radius); gl.uniform1f(U.Veins, o.veins)
            }
            gl.depthMask(mode < 2 || mode === 5)
            gl.drawArrays(gl.TRIANGLES, 0, m.count)
        }

        function project(p) {
            var c = Math.cos(camera.pitch), s = Math.sin(camera.pitch), t = camera.target
            var up = (p[1] - t[1]) * c - (p[2] - t[2]) * s
            return { x: ((p[0] - t[0]) / view.ex * 0.5 + 0.5) * view.w, y: (0.5 - up / view.ey * 0.5) * view.h }
        }

        function texture() {
            var tex = gl.createTexture()
            gl.bindTexture(gl.TEXTURE_2D, tex)
            ;[[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function(x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]) })
            return tex
        }
        function upload(tex, n, pixels) {
            gl.bindTexture(gl.TEXTURE_2D, tex)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        }

        // Screen point to the horizontal plane at the given height.
        function ground(px, py, height) {
            var c = Math.cos(camera.pitch), s = Math.sin(camera.pitch), t = camera.target
            var up = (1 - py / view.h * 2) * view.ey
            return { x: t[0] + (px / view.w * 2 - 1) * view.ex, z: t[2] - (up - (height - t[1]) * c) / s }
        }

        return {
            camera: camera, begin: begin, mesh: mesh, draw: draw, texture: texture, upload: upload, project: project, ground: ground,
            unit: function() { return view.w / view.ex / 2 },
            glOn: function() { return !gl.isContextLost() },
            dispose: function() { gl.deleteProgram(program) }
        }
    }

    window.petriGL = { create: create }
})()
