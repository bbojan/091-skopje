"""Creates the materials in Content/Materials: thin wrappers round the HLSL in Shaders/. Run after changing this file:
   Tools/materials.sh"""
import unreal
M = unreal.MaterialEditingLibrary
T = unreal.AssetToolsHelpers.get_asset_tools()
DIR = '/Game/Materials'
E = unreal.EditorAssetLibrary

def asset(name, cls, factory):
    p = f'{DIR}/{name}'
    if E.does_asset_exist(p): E.delete_asset(p)
    return T.create_asset(name, DIR, cls, factory)

# the values every material reads, in the order Shaders/Common.ush and SkLook.cpp use
mpc = E.load_asset(f'{DIR}/MPC_Look') if E.does_asset_exist(f'{DIR}/MPC_Look') else T.create_asset('MPC_Look', DIR, unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew())
if len(mpc.get_editor_property('vector_parameters')) != 60:
    vs = []
    for i in range(60):
        v = unreal.CollectionVectorParameter()
        v.set_editor_property('parameter_name', f'V{i}')
        v.set_editor_property('default_value', unreal.LinearColor(0, 0, 0, 0))
        vs.append(v)
    mpc.set_editor_property('vector_parameters', vs)
    E.save_loaded_asset(mpc)

F1, F2, F3, F4 = (getattr(unreal.CustomMaterialOutputType, f'CMOT_FLOAT{i}') for i in (1, 2, 3, 4))
P = unreal.MaterialProperty

class Mat:
    def __init__(s, name, blend=unreal.BlendMode.BLEND_OPAQUE, lit=True, two=False, post=None, instanced=False):
        s.m = asset(name, unreal.Material, unreal.MaterialFactoryNew()); s.name = name
        s.m.set_editor_property('blend_mode', blend)
        s.m.set_editor_property('two_sided', two)
        s.m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_DEFAULT_LIT if lit else unreal.MaterialShadingModel.MSM_UNLIT)
        if post is not None:
            s.m.set_editor_property('material_domain', unreal.MaterialDomain.MD_POST_PROCESS)
            s.m.set_editor_property('blendable_location', post)
        if instanced: s.m.set_editor_property('used_with_instanced_static_meshes', True)
    def x(s, cls, **kw):
        e = M.create_material_expression(s.m, getattr(unreal, 'MaterialExpression' + cls))
        for k, v in kw.items(): e.set_editor_property(k, v)
        return e
    def scalar(s, name, v): return s.x('ScalarParameter', parameter_name=name, default_value=v)
    def vector(s, name, v): return (s.x('VectorParameter', parameter_name=name, default_value=unreal.LinearColor(*v)), 'RGBA')
    def pos(s): return s.x('LocalPosition', local_origin=unreal.LocalPositionOrigin.PRIMITIVE)
    def vc(s): return s.x('VertexColor')
    def normal(s): return s.x('VertexNormalWS')
    def custom(s, code, out, inputs, extra=(), include=()):
        c = s.x('Custom', code=code, output_type=out, description=s.name)
        ins = []
        s_in = dict(inputs)
        if 'C' in s_in: s_in['Ca'] = (s_in['C'], 'A')
        s_in['Look'] = s.x('CollectionParameter', collection=mpc, parameter_name='V0')
        for k in s_in:
            i = unreal.CustomInput(); i.set_editor_property('input_name', k); ins.append(i)
        c.set_editor_property('inputs', ins)
        outs = []
        for k, t in extra:
            o = unreal.CustomOutput(); o.set_editor_property('output_name', k); o.set_editor_property('output_type', t); outs.append(o)
        c.set_editor_property('additional_outputs', outs)
        c.set_editor_property('include_file_paths', [f'/Project/{f}.ush' for f in include])
        for k, e in s_in.items():
            e, o = e if isinstance(e, tuple) else (e, '')
            if not M.connect_material_expressions(e, o, c, k): unreal.log_error(f'{s.name}: input {k} not connected')
        return c
    def out(s, e, prop, name=''):
        if not M.connect_material_property(e, name, prop): unreal.log_error(f'{s.name}: {prop} not connected')
    def lit(s, c):
        s.out(c, P.MP_BASE_COLOR, 'return' if c.get_editor_property('additional_outputs') else '')
        s.out(c, P.MP_EMISSIVE_COLOR, 'Em')
        s.out(s.x('Constant', r=1.0), P.MP_ROUGHNESS); s.out(s.x('Constant', r=0.0), P.MP_SPECULAR)
        return s
    def done(s):
        M.recompile_material(s.m); E.save_loaded_asset(s.m)

MASK = unreal.BlendMode.BLEND_MASKED
EM = (('Em', F3),)
INSIDE = '\nMask = (w.x < Bounds.x || w.z < Bounds.y || w.x > Bounds.z || w.z > Bounds.w) ? 0.0 : 1.0;'

for edge in (False, True):
    ex = EM + ((('Mask', F1),) if edge else ())
    sfx = 'Edge' if edge else ''
    m = Mat('M_Ground' + sfx, MASK if edge else unreal.BlendMode.BLEND_OPAQUE)
    i = {'C': m.vc(), 'L': m.pos(), 'N': m.normal(), 'Farm': m.vector('Farm', (0, 0, 0, 0))}
    if edge: i['Bounds'] = m.vector('Bounds', (-1e9, -1e9, 1e9, 1e9))
    c = m.custom('float3 w = skPos(L);\nfloat3 b = ground(lin(C.rgb), true, w, N.z, Farm.x, Farm.yz);\nEm = b * hemi(N.z);' + (INSIDE if edge else '') + '\nreturn b;', F3, i, ex, ('Ground',))
    if edge: m.out(c, P.MP_OPACITY_MASK, 'Mask')
    m.lit(c).done()

    m = Mat('M_Facade' + sfx, MASK if edge else unreal.BlendMode.BLEND_OPAQUE)
    i = {'C': m.vc(), 'L': m.pos(), 'N': m.normal(), 'UA': m.x('TextureCoordinate', coordinate_index=0), 'UB': m.x('TextureCoordinate', coordinate_index=1)}
    if edge: i['Bounds'] = m.vector('Bounds', (-1e9, -1e9, 1e9, 1e9))
    c = m.custom('float3 w = skPos(L);\nfloat3 glow;\nfloat3 b = facade(lin(C.rgb), float4(UA, UB), w.y, N.z, glow);\nEm = b * hemi(N.z) + glow;' + (INSIDE if edge else '') + '\nreturn b;', F3, i, ex, ('Facade',))
    if edge: m.out(c, P.MP_OPACITY_MASK, 'Mask')
    m.lit(c).done()

m = Mat('M_GroundFar')
t = m.x('TextureSampleParameter2D', parameter_name='Tex', texture=E.load_asset('/Engine/EngineResources/WhiteSquareTexture'))
c = m.custom('float3 w = skPos(L);\nfloat3 b = ground(T, false, w, N.z, Farm.x, Farm.yz);\nEm = b * hemi(N.z);\nreturn b;', F3,
             {'T': (t, 'RGB'), 'L': m.pos(), 'N': m.normal(), 'Farm': m.vector('Farm', (0, 0, 0, 0))}, EM, ('Ground',))
m.lit(c).done()

def instance(m):
    return [m.x('PerInstanceCustomData', data_index=i, const_default_value=1.0) for i in range(4)]

m = Mat('M_Foliage', instanced=True)
k = instance(m)
c = m.custom('float3 b = foliage(C.rgb * float3(I0, I1, I2), Ca * I3, skPos(L), N.z, skDir(N));\nEm = b * hemi(N.z);\nreturn b;', F3,
             {'C': m.vc(), 'L': m.pos(), 'N': m.normal(), 'I0': k[0], 'I1': k[1], 'I2': k[2], 'I3': k[3]}, EM, ('Foliage',))
m.lit(c).done()

# plain vertex colours; sRGB for monuments, linear × the instance's colour for parked cars
for name, two, inst in (('M_Plain', False, False), ('M_PlainTwo', True, False), ('M_PlainInst', False, True), ('M_PlainInstTwo', True, True)):
    m = Mat(name, two=two, instanced=inst)
    i = {'C': m.vc(), 'N': m.normal(), 'Tint': m.vector('Tint', (1, 1, 1, 1)), 'L': m.pos(), 'FarSnow': m.scalar('FarSnow', 0.0), 'Linear': m.scalar('Linear', 0.0)}
    col = ''
    if inst:
        for j, k in enumerate(instance(m)[:3]): i[f'I{j}'] = k
        col = ' * float3(I0, I1, I2)'
    if two: i['Sg'] = m.x('TwoSidedSign')
    ny = 'N.z * Sg' if two else 'N.z'
    c = m.custom(f'float3 b = (Linear > 0.5 ? C.rgb : lin(C.rgb)) * Tint.rgb{col};\nif (FarSnow * g_snow > 0.0) b = lerp(b, float3(0.9, 0.92, 0.97), 0.92 * g_snow * smoothstep(g_snow_line - 60.0, g_snow_line + 60.0, L.z * 0.01));\nEm = b * hemi({ny}) + Ca * Tint.a * (1.0 - Linear) * g_night * float3(1.0, 0.62, 0.19);\nreturn b;', F3, i, EM, ('Common',))
    m.lit(c).done()
m = Mat('M_Cars', instanced=True)
k = instance(m)
c = m.custom('float3 b = C.rgb * float3(I0, I1, I2);\nEm = b * hemi(N.z);\nreturn b;', F3, {'C': m.vc(), 'N': m.normal(), 'I0': k[0], 'I1': k[1], 'I2': k[2]}, EM, ('Common',))
m.lit(c).done()

S = unreal.SceneTextureId
m = Mat('M_Ink', lit=False, post=unreal.BlendableLocation.BL_SCENE_COLOR_BEFORE_DOF)
c = m.custom('return inkPass(Col.rgb, GetDefaultSceneTextureUV(Parameters, 1), Parameters.SvPosition.xy, skPos(WSDemote(WP)));', F3,
             {'Col': (m.x('SceneTexture', scene_texture_id=S.PPI_POST_PROCESS_INPUT0), 'Color'), 'Dep': (m.x('SceneTexture', scene_texture_id=S.PPI_SCENE_DEPTH), 'Color'),
              'Nor': (m.x('SceneTexture', scene_texture_id=S.PPI_WORLD_NORMAL), 'Color'), 'WP': m.x('WorldPosition')}, (), ('Ink',))
m.out(c, P.MP_EMISSIVE_COLOR); m.done()
m = Mat('M_Out', lit=False, post=unreal.BlendableLocation.BL_REPLACING_TONEMAPPER)
c = m.custom('return outPass(SceneTextureLookup(ClampSceneTextureUV(ViewportUVToSceneTextureUV(heatUV(GetViewportUV(Parameters)), 14), 14), 14, true).rgb, Parameters.SvPosition.xy);', F3, {'Col': (m.x('SceneTexture', scene_texture_id=S.PPI_POST_PROCESS_INPUT0), 'Color')}, (), ('Out',))
m.out(c, P.MP_EMISSIVE_COLOR); m.done()
# ------------------------------------------------------------- pictures
WHITE = E.load_asset('/Engine/EngineResources/WhiteSquareTexture')
def tex(m, name='Tex', uv=None):
    t = m.x('TextureSampleParameter2D', parameter_name=name, texture=WHITE)
    if uv: M.connect_material_expressions(uv, '', t, 'UVs')
    return t
m = Mat('M_Textured', MASK, two=True)
uv = m.custom('return FlipV > 0.5 ? 1.0 - UV : float2(Flip > 0.5 && Sg < 0.0 ? 1.0 - UV.x : UV.x, UV.y);', F2, {'UV': m.x('TextureCoordinate'), 'Sg': m.x('TwoSidedSign'), 'Flip': m.scalar('Flip', 0.0), 'FlipV': m.scalar('FlipV', 0.0)}, (), ('Common',))
t = tex(m, uv=uv)
c = m.custom('Em = T * hemi(N.z * Sg);\nreturn T;', F3, {'T': (t, 'RGB'), 'N': m.normal(), 'Sg': m.x('TwoSidedSign')}, EM, ('Common',))
m.out(t, P.MP_OPACITY_MASK, 'A'); m.lit(c).done()

# the tow banner: an instance is a piece of cloth between two upright edges (place, how far along; twice), its words read from both sides
m = Mat('M_Banner', two=True, instanced=True)
i = {f'D{k}': m.x('PerInstanceCustomData', data_index=k, const_default_value=0.0) for k in range(8)}
i.update({'UV': m.x('TextureCoordinate'), 'L': m.pos()})
v = m.custom('float k = UV.x * 0.5 + 0.5;\nUu = float2(lerp(D3, D7, k), 1.0 - UV.y);\nfloat2 d = normalize(float2(D4 - D0, D6 - D2) + float2(1e-5, 0.0));\nNr = normalize(float3(-d.y, d.x, 0.15));\nreturn (lerp(float3(D0, D1, D2), float3(D4, D5, D6), k) + float3(0.0, (UV.y - 0.5) * 6.2, 0.0)).xzy * 100.0 - L;', F3, i, (('Uu', F2), ('Nr', F3)), ('Common',))
m.out(v, P.MP_WORLD_POSITION_OFFSET, 'return')
ip = []
for k in ('Uu', 'Nr'):
    t = m.x('VertexInterpolator'); M.connect_material_expressions(v, k, t, ''); ip.append(t)
uv = m.custom('return float2(Sg < 0.0 ? UV.x : 1.0 - UV.x, UV.y);', F2, {'UV': ip[0], 'Sg': m.x('TwoSidedSign')}, (), ('Common',))
t = tex(m, uv=uv)
c = m.custom('Em = T * hemi(N.z);\nNn = N;\nreturn T;', F3, {'T': (t, 'RGB'), 'N': ip[1]}, EM + (('Nn', F3),), ('Common',))
m.m.set_editor_property('tangent_space_normal', False); m.out(c, P.MP_NORMAL, 'Nn'); m.lit(c).done()

m = Mat('M_Country')
box = m.vector('Box', (0, 0, 1, 1))
uv = m.custom('return (skPos(L).xz - Box.xy) / Box.zw;', F2, {'L': m.pos(), 'Box': box}, (), ('Common',))
o, z = tex(m, 'Overlay', uv), tex(m, 'Zone', uv)
c = m.custom('float3 b = lin(C.rgb);\nif (Hover > 0.0 && abs(floor(Z * 255.0 + 0.5) - Hover) < 0.5) b = lerp(b, float3(1.0, 0.85, 0.52), 0.45);\nb = lerp(b, O, Oa);\nEm = b * hemi(N.z);\nreturn b;', F3,
             {'C': m.vc(), 'N': m.normal(), 'O': (o, 'RGB'), 'Oa': (o, 'A'), 'Z': (z, 'R'), 'Hover': m.scalar('Hover', 0.0)}, EM, ('Common',))
m.lit(c).done()

# ------------------------------------------------------------- see-through and glowing things, drawn after the ink
ADD, MIX = unreal.BlendMode.BLEND_ADDITIVE, unreal.BlendMode.BLEND_TRANSLUCENT
class Fx(Mat):
    """unlit, both sides; vertex(): the code gives the new place `o.p` and up to 5 numbers for the pixels (o.c, o.s)"""
    def __init__(s, name, blend, instanced=False, no_depth=False):
        super().__init__(name, blend, lit=False, two=True, instanced=instanced)
        if no_depth: s.m.set_editor_property('disable_depth_test', True)
    def vertex(s, code, inputs):
        i = dict(inputs); i['L'] = s.pos()
        v = s.custom(code + '\nCc = o.c; Ss = o.s;\nreturn (o.p.xzy * 100.0 - L);', F3, i, (('Cc', F2), ('Ss', F3)), ('Fx',))
        s.out(v, P.MP_WORLD_POSITION_OFFSET, 'return')
        r = []
        for k in ('Cc', 'Ss'):
            t = s.x('VertexInterpolator'); M.connect_material_expressions(v, k, t, ''); r.append(t)
        return r
    def pixel(s, code, inputs):
        c = s.custom('float4 k = ' + code + ';\nA = saturate(k.a);\nreturn k.rgb;', F3, inputs, (('A', F1),), ('Fx',))
        s.out(c, P.MP_EMISSIVE_COLOR, 'return')
        if s.m.get_editor_property('blend_mode') == MIX: s.out(c, P.MP_OPACITY, 'A')
        s.done()
def cd(m, n, first=0): return {f'D{i}': m.x('PerInstanceCustomData', data_index=i, const_default_value=0.0) for i in range(first, first + n)}
def uvs(m): return {'UV': m.x('TextureCoordinate', coordinate_index=0), 'UA': m.x('TextureCoordinate', coordinate_index=1), 'UB': m.x('TextureCoordinate', coordinate_index=2)}

m = Mat('M_Traffic', instanced=True)
path = m.x('TextureObjectParameter', parameter_name='Path', texture=E.load_asset('/Engine/EngineResources/Black') or WHITE, sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
i = cd(m, 8); i.update({'L': m.pos(), 'Path': path, 'T': m.scalar('T', 0.0), 'Size': m.scalar('Size', 1.0), 'Bob': m.scalar('Bob', 0.0), 'Umb': m.scalar('Umbrella', 0.0)})
v = m.custom('float2 d;\nfloat3 p = agent(Path, float4(D0, D1, D2, D3), float4(D4, D5, D6, D7), skPos(L), T, Size, Bob, Umb, d);\nDir = d;\nreturn p.xzy * 100.0 - L;', F3, i, (('Dir', F2),), ('Fx',))
m.out(v, P.MP_WORLD_POSITION_OFFSET, 'return')
di = m.x('VertexInterpolator'); M.connect_material_expressions(v, 'Dir', di, '')
k = cd(m, 3, 8)
c = m.custom('float3 b = lin(C.rgb) * float3(D8, D9, D10);\nEm = b * hemi(N.z);\nNr = normalize(float3(Dir.x * N.x - Dir.y * N.y, Dir.y * N.x + Dir.x * N.y, N.z));\nreturn b;', F3, {'C': m.vc(), 'N': m.normal(), 'Dir': di, **k}, EM + (('Nr', F3),), ('Common',))
m.m.set_editor_property('tangent_space_normal', False); m.out(c, P.MP_NORMAL, 'Nr'); m.lit(c).done()

m = Fx('M_Beams', ADD, True)
path = m.x('TextureObjectParameter', parameter_name='Path', texture=E.load_asset('/Engine/EngineResources/Black') or WHITE, sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
i = cd(m, 8); i.update({'UV': m.x('TextureCoordinate'), 'Path': path, 'T': m.scalar('T', 0.0), 'Size': m.scalar('Size', 1.0)})
cc, ss = m.vertex('float2 d; FxOut o;\no.p = agent(Path, float4(D0, D1, D2, D3), float4(D4, D5, D6, D7), float3(UV.x * 5.5 + 7.5, 0.35, (UV.y - 0.5) * 5.5), T, Size, 0.0, 0.0, d);\no.c = float2(UV.x * 0.5 + 0.5, UV.y); o.s = 0.0;', i)
m.pixel('float4(float3(1.0, 0.76, 0.39) * softDisc(Cc) * 0.7 * smoothstep(0.15, 0.9, g_night), 1.0)', {'Cc': cc})

m = Fx('M_Glow', ADD, True)
m.pixel('float4(Colour.rgb * softDisc(UV) * Strength, 1.0)', {'UV': m.x('TextureCoordinate'), 'Colour': m.vector('Colour', (1, 0.45, 0.1, 1)), 'Strength': m.scalar('Strength', 0.5)})
m = Fx('M_Flame', ADD)
m.pixel('float4(pow(max(C.rgb, 0.0), 2.2) * Strength, 1.0)', {'C': m.vc(), 'Strength': m.scalar('Strength', 1.0)})
m = Fx('M_Add', ADD)
m.pixel('float4(Colour.rgb, 1.0)', {'Colour': m.vector('Colour', (0.2, 0.2, 0.2, 1))})
m = Fx('M_Overlay', MIX, no_depth=True)
m.pixel('Colour', {'Colour': m.vector('Colour', (1, 1, 1, 0.7))})
m = Mat('M_Unlit', lit=False, two=True, instanced=True)
c = m.custom('return Colour.rgb;', F3, {'Colour': m.vector('Colour', (1, 1, 1, 1))}, (), ('Common',)); m.out(c, P.MP_EMISSIVE_COLOR); m.done()
m = Fx('M_Glass', MIX)
m.pixel('float4(lin(C.rgb) * Tint.rgb * litBy(skDir(N) * Sg) + Glow.rgb, lerp(1.0, Ca, Own) * Tint.a)', {'C': m.vc(), 'N': m.normal(), 'Sg': m.x('TwoSidedSign'), 'Tint': m.vector('Tint', (1, 1, 1, 1)), 'Glow': m.vector('Glow', (0, 0, 0, 0)), 'Own': m.scalar('OwnAlpha', 1.0)})

m = Fx('M_Fire', MIX); u = uvs(m)
ft, fr, fh = m.scalar('T', 0.0), m.scalar('R', 10.0), m.scalar('H', 0.0)
cc, ss = m.vertex('FxOut o = fireV(UV, float4(UA, UB), T, R, H, At.xyz, Slope.xy);', {**u, 'T': ft, 'R': fr, 'H': fh, 'At': m.vector('At', (0, 0, 0, 0)), 'Slope': m.vector('Slope', (0, 0, 0, 0))})
m.pixel('fireP(Cc, Ss, T)', {'Cc': cc, 'Ss': ss, 'T': ft})
m = Fx('M_Smoke', MIX); u = uvs(m)
cc, ss = m.vertex('FxOut o = smokeV(UV, float4(UA, UB), T, R, H, Scale, T0, T1, At.xyz, Slope.xy);', {**u, 'T': m.scalar('T', 0.0), 'R': m.scalar('R', 10.0), 'H': m.scalar('H', 100.0), 'Scale': m.scalar('Scale', 1.0), 'T0': m.scalar('T0', 0.0), 'T1': m.scalar('T1', 1e9), 'At': m.vector('At', (0, 0, 0, 0)), 'Slope': m.vector('Slope', (0, 0, 0, 0))})
m.pixel('smokeP(Cc, Ss, Dark.rgb, Light.rgb)', {'Cc': cc, 'Ss': ss, 'Dark': m.vector('Dark', (0.1, 0.1, 0.1, 1)), 'Light': m.vector('Light', (0.8, 0.8, 0.8, 1))})
m = Fx('M_Water', MIX, True)
i = cd(m, 10); i.update({'UV': m.x('TextureCoordinate'), 'T': m.scalar('T', 0.0)})
cc, ss = m.vertex('FxOut o = waterV(UV, float4(D0, D1, D2, D3), float4(D4, D5, D6, D7), float2(D8, D9), T);', i)
m.pixel('waterP(Cc, Ss)', {'Cc': cc, 'Ss': ss})
m = Fx('M_Precip', MIX); u = uvs(m)
cc, ss = m.vertex('FxOut o = precipV(UV, float3(UA, UB.x), UB.y, T, Centre.w, Amount.x, Amount.y, Centre.xyz);', {**u, 'T': m.scalar('T', 0.0), 'Centre': m.vector('Centre', (0, 0, 0, 100)), 'Amount': m.vector('Amount', (0, 0, 0, 0))})
m.pixel('precipP(Cc, Ss, HalfSize.xy)', {'Cc': cc, 'Ss': ss, 'HalfSize': m.vector('HalfSize', (1e9, 1e9, 0, 0))})
# an instance: place, size, colour, opacity
for name, blend in (('M_Puff', MIX), ('M_PuffGlow', ADD)):
    m = Fx(name, blend, True)
    i = cd(m, 4); i['UV'] = m.x('TextureCoordinate'); kind = m.scalar('Kind', 0.0)
    cc, ss = m.vertex('FxOut o; o.c = float2(UV.x, UV.y * 2.0 - 1.0); o.p = float3(D0, D1, D2) + (g_right * o.c.x + g_up * o.c.y) * D3;\no.s = float3(smoothstep(90.0, 420.0, distance(float3(D0, D1, D2), g_eye)), 0.0, 0.0);', i)
    k = cd(m, 5, 4)
    if blend == MIX: m.pixel('puffP(Cc, float4(D4, D5, D6, D7), D8, Kind, Ss.x)', {'Cc': cc, 'Ss': ss, 'Kind': kind, **k})
    else: m.pixel('float4(float3(D4, D5, D6) * pow(max(1.0 - length(Cc), 0.0), 1.6) * D7, 1.0)', {'Cc': cc, **k})
# trees near someone walking: the one the camera stands in is left out
m = Mat('M_FoliageNear', instanced=True)
k = instance(m)
at = m.x('TransformPosition', transform_source_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE, transform_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD)
M.connect_material_expressions(m.x('Constant3Vector', constant=unreal.LinearColor(0, 0, 0, 0)), '', at, '')
v = m.custom('float3 a = WSDemote(At);\nreturn distance(skPos(a), g_eye) < g_near ? a - WSDemote(Wp) : (float3)0.0;', F3, {'At': at, 'Wp': m.x('WorldPosition')}, (), ('Common',))
m.out(v, P.MP_WORLD_POSITION_OFFSET)
c = m.custom('float3 b = foliage(C.rgb * float3(I0, I1, I2), Ca * I3, skPos(L), N.z, skDir(N));\nEm = b * hemi(N.z);\nreturn b;', F3,
             {'C': m.vc(), 'L': m.pos(), 'N': m.normal(), 'I0': k[0], 'I1': k[1], 'I2': k[2], 'I3': k[3]}, EM, ('Foliage',))
m.lit(c).done()
unreal.log('091 materials made')
