"""Cree les materiaux anatomiques au demarrage de l'editeur s'ils manquent.
Le grain procedural est illustratif : ce n'est pas une texture histologique."""
import unreal

FOLDER = "/Game/Anatomy"


def build(name, translucent):
    path = FOLDER + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return
    lib = unreal.MaterialEditingLibrary
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, FOLDER, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("two_sided", True)
    if translucent:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
        mat.set_editor_property("translucency_lighting_mode",
                                unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    else:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
        mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_SUBSURFACE)

    def node(cls, **props):
        e = lib.create_material_expression(mat, cls, -600, 0)
        for key, value in props.items():
            e.set_editor_property(key, value)
        return e

    def link(a, b, pin=""):
        if not lib.connect_material_expressions(a, "", b, pin):
            raise RuntimeError("connexion refusee vers " + pin)

    def out(e, prop):
        if not lib.connect_material_property(e, "", prop):
            raise RuntimeError("sortie refusee " + str(prop))

    def scalar(pname, value):
        return node(unreal.MaterialExpressionScalarParameter, parameter_name=pname, default_value=value)

    def vector(pname, r, g, b):
        return node(unreal.MaterialExpressionVectorParameter, parameter_name=pname,
                    default_value=unreal.LinearColor(r, g, b, 1.0))

    def mul(a, b=None, const=None):
        e = node(unreal.MaterialExpressionMultiply)
        link(a, e, "A")
        if b is None:
            e.set_editor_property("const_b", const)
        else:
            link(b, e, "B")
        return e

    color = vector("Color", 0.4, 0.2, 0.18)
    tint = vector("HighlightColor", 0.02, 0.6, 0.75)
    highlight = scalar("Highlight", 0.0)
    position = node(unreal.MaterialExpressionWorldPosition)

    grain = node(unreal.MaterialExpressionNoise, scale=1.3, levels=3, output_min=0.80, output_max=1.14)
    link(position, grain, "Position")
    base = node(unreal.MaterialExpressionLinearInterpolate)
    link(mul(color, grain), base, "A")
    link(tint, base, "B")
    link(highlight, base, "Alpha")
    out(base, unreal.MaterialProperty.MP_BASE_COLOR)
    out(mul(mul(tint, highlight), const=0.12), unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    wet = node(unreal.MaterialExpressionNoise, scale=0.35, levels=2, output_min=0.75, output_max=1.25)
    link(position, wet, "Position")
    out(mul(scalar("Roughness", 0.45), wet), unreal.MaterialProperty.MP_ROUGHNESS)
    out(scalar("Specular", 0.45), unreal.MaterialProperty.MP_SPECULAR)

    # Plan de coupe : conserve dot(position, ClipNormal) <= ClipOffset.
    dot = node(unreal.MaterialExpressionDotProduct)
    link(position, dot, "A")
    link(vector("ClipNormal", 0.0, 0.0, 0.0), dot, "B")
    diff = node(unreal.MaterialExpressionSubtract)
    link(scalar("ClipOffset", 100000.0), diff, "A")
    link(dot, diff, "B")
    mask = node(unreal.MaterialExpressionSaturate)
    link(mul(diff, const=1000.0), mask)

    if translucent:
        out(mul(scalar("Opacity", 0.16), mask), unreal.MaterialProperty.MP_OPACITY)
    else:
        out(mask, unreal.MaterialProperty.MP_OPACITY_MASK)
        out(mul(color, const=0.7), unreal.MaterialProperty.MP_SUBSURFACE_COLOR)
        out(node(unreal.MaterialExpressionConstant, r=0.55), unreal.MaterialProperty.MP_OPACITY)

    lib.recompile_material(mat)
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    unreal.log("ANATOMIA : materiau cree " + path)


def build_all():
    for name, translucent in (("M_AnatomieOpaque_v1", False), ("M_AnatomieVerre_v1", True)):
        try:
            build(name, translucent)
        except Exception as error:
            unreal.log_error("ANATOMIA : materiau {} non cree : {}".format(name, error))
            # Ne pas conserver un materiau incomplet.
            unreal.EditorAssetLibrary.delete_asset(FOLDER + "/" + name)


_ticks = [0]


def _on_tick(_delta):
    _ticks[0] += 1
    if _ticks[0] == 10:
        unreal.unregister_slate_post_tick_callback(_handle)
        build_all()


_handle = unreal.register_slate_post_tick_callback(_on_tick)
