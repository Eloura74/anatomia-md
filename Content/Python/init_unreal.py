"""Cree les materiaux anatomiques au demarrage de l'editeur s'ils manquent.
Grain, microrelief et remplissage de section sont illustratifs, pas histologiques."""
import unreal

FOLDER = "/Game/Anatomy"


class Graph:
    def __init__(self, name):
        self.lib = unreal.MaterialEditingLibrary
        self.path = FOLDER + "/" + name
        self.mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            name, FOLDER, unreal.Material, unreal.MaterialFactoryNew())

    def node(self, cls, **props):
        e = self.lib.create_material_expression(self.mat, cls, -600, 0)
        for key, value in props.items():
            e.set_editor_property(key, value)
        return e

    def link(self, a, b, pin=""):
        # Un nom de broche vide designe la premiere entree du noeud.
        if not self.lib.connect_material_expressions(a, "", b, pin):
            raise RuntimeError("connexion refusee vers '{}' ({})".format(pin, b.get_class().get_name()))

    def out(self, e, prop):
        if not self.lib.connect_material_property(e, "", prop):
            raise RuntimeError("sortie refusee " + str(prop))

    def scalar(self, pname, value):
        return self.node(unreal.MaterialExpressionScalarParameter, parameter_name=pname, default_value=value)

    def vector(self, pname, r, g, b):
        return self.node(unreal.MaterialExpressionVectorParameter, parameter_name=pname,
                         default_value=unreal.LinearColor(r, g, b, 1.0))

    def value(self, x):
        return self.node(unreal.MaterialExpressionConstant, r=x)

    def two(self, cls, a, b):
        e = self.node(cls)
        self.link(a, e, "A")
        self.link(b, e, "B")
        return e

    def mul(self, a, b):
        return self.two(unreal.MaterialExpressionMultiply, a, b)

    def add(self, a, b):
        return self.two(unreal.MaterialExpressionAdd, a, b)

    def sub(self, a, b):
        return self.two(unreal.MaterialExpressionSubtract, a, b)

    def lerp(self, a, b, alpha):
        e = self.two(unreal.MaterialExpressionLinearInterpolate, a, b)
        self.link(alpha, e, "Alpha")
        return e

    def saturate(self, a):
        e = self.node(unreal.MaterialExpressionSaturate)
        self.link(a, e)
        return e

    def noise(self, scale, low, high, levels=2, position=None):
        e = self.node(unreal.MaterialExpressionNoise, scale=scale, levels=levels,
                      output_min=low, output_max=high)
        if position is not None:
            self.link(position, e)
        return e

    def finish(self):
        self.lib.recompile_material(self.mat)
        unreal.EditorAssetLibrary.save_loaded_asset(self.mat)
        unreal.log("ANATOMIA : materiau cree " + self.path)


def optional(label, action):
    """Un effet secondaire qui echoue ne doit pas empecher de creer le materiau."""
    try:
        action()
    except Exception as error:
        unreal.log_warning("ANATOMIA : effet '{}' ignore : {}".format(label, error))


def clip_mask(g, position):
    # Conserve dot(position, ClipNormal) <= ClipOffset.
    dot = g.two(unreal.MaterialExpressionDotProduct, position, g.vector("ClipNormal", 0.0, 0.0, 0.0))
    return g.saturate(g.mul(g.sub(g.scalar("ClipOffset", 100000.0), dot), g.value(1000.0)))


def build_opaque(name):
    g = Graph(name)
    g.mat.set_editor_property("two_sided", True)
    g.mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
    g.mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_SUBSURFACE)

    color = g.vector("Color", 0.3, 0.1, 0.08)
    tint = g.vector("HighlightColor", 0.02, 0.6, 0.75)
    highlight = g.scalar("Highlight", 0.0)
    position = g.node(unreal.MaterialExpressionWorldPosition)

    # Variation de teinte a deux echelles.
    mottle = g.mul(g.noise(0.22, 0.86, 1.12), g.noise(3.2, 0.92, 1.08, 3))
    surface = g.lerp(g.mul(color, mottle), tint, highlight)

    # Face arriere visible pendant une coupe = interieur d'un volume ferme :
    # on la remplit d'une teinte unie pour figurer la section.
    sign = g.node(unreal.MaterialExpressionTwoSidedSign)
    cut = g.mul(g.saturate(g.mul(sign, g.value(-1.0))), g.scalar("SectionOn", 0.0))
    black = g.value(0.0)

    glow = g.add(g.mul(color, g.value(0.03)), g.mul(g.mul(tint, highlight), g.value(0.12)))
    section = g.mul(g.mul(color, g.noise(1.6, 0.75, 1.05, 2)), g.value(0.85))
    g.out(g.lerp(surface, black, cut), unreal.MaterialProperty.MP_BASE_COLOR)
    g.out(g.lerp(glow, section, cut), unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    rough = g.mul(g.scalar("Roughness", 0.6), g.noise(0.9, 0.85, 1.2))
    g.out(g.lerp(rough, g.value(1.0), cut), unreal.MaterialProperty.MP_ROUGHNESS)
    g.out(g.lerp(g.scalar("Specular", 0.3), black, cut), unreal.MaterialProperty.MP_SPECULAR)
    g.out(clip_mask(g, position), unreal.MaterialProperty.MP_OPACITY_MASK)

    def subsurface():
        g.out(g.lerp(g.mul(color, g.value(0.3)), black, cut), unreal.MaterialProperty.MP_SUBSURFACE_COLOR)
        g.out(g.value(0.75), unreal.MaterialProperty.MP_OPACITY)

    def relief():
        # Microrelief procedural en espace tangent.
        strength = g.scalar("Relief", 0.22)
        shifted = g.add(position, g.node(unreal.MaterialExpressionConstant3Vector,
                                         constant=unreal.LinearColor(17.3, 5.1, 9.7, 1.0)))
        nx = g.mul(g.noise(2.4, -1.0, 1.0, 3), strength)
        ny = g.mul(g.noise(2.4, -1.0, 1.0, 3, shifted), strength)
        xy = g.two(unreal.MaterialExpressionAppendVector, nx, ny)
        normal = g.two(unreal.MaterialExpressionAppendVector, xy, g.value(1.0))
        g.out(normal, unreal.MaterialProperty.MP_NORMAL)

    optional("diffusion sous-surfacique", subsurface)
    optional("microrelief", relief)
    g.finish()


def build_glass(name):
    g = Graph(name)
    g.mat.set_editor_property("two_sided", False)
    g.mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    optional("eclairage translucide", lambda: g.mat.set_editor_property(
        "translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING))

    color = g.vector("Color", 0.3, 0.1, 0.08)
    position = g.node(unreal.MaterialExpressionWorldPosition)
    g.out(color, unreal.MaterialProperty.MP_BASE_COLOR)
    g.out(g.mul(color, g.value(0.18)), unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    g.out(g.value(0.55), unreal.MaterialProperty.MP_ROUGHNESS)
    opacity = [g.scalar("Opacity", 0.14)]

    def edges():
        # Contours plus denses que le centre : la forme reste lisible.
        fresnel = g.node(unreal.MaterialExpressionFresnel, exponent=2.5, base_reflect_fraction=0.04)
        opacity[0] = g.mul(opacity[0], g.add(g.value(0.25), g.mul(fresnel, g.value(2.6))))

    optional("contours", edges)
    g.out(g.mul(opacity[0], clip_mask(g, position)), unreal.MaterialProperty.MP_OPACITY)
    g.finish()


def build_backdrop(name):
    g = Graph(name)
    g.mat.set_editor_property("two_sided", True)
    g.mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    view = g.node(unreal.MaterialExpressionCameraVectorWS)
    z = g.node(unreal.MaterialExpressionComponentMask, r=False, g=False, b=True, a=False)
    g.link(view, z)
    height = g.saturate(g.add(g.mul(z, g.value(-1.6)), g.value(0.5)))

    def shade(r, gr, b):
        return g.node(unreal.MaterialExpressionConstant3Vector, constant=unreal.LinearColor(r, gr, b, 1.0))

    g.out(g.lerp(shade(0.004, 0.005, 0.007), shade(0.040, 0.050, 0.064), height),
          unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    g.finish()


def build_all():
    for name, builder in (("M_AnatomieOpaque_v2", build_opaque), ("M_AnatomieVerre_v2", build_glass),
                          ("M_AnatomieFond_v2", build_backdrop)):
        path = FOLDER + "/" + name
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            continue
        try:
            builder(name)
        except Exception as error:
            unreal.log_error("ANATOMIA : materiau {} non cree : {}".format(name, error))
            unreal.EditorAssetLibrary.delete_asset(path)


_ticks = [0]


def _on_tick(_delta):
    _ticks[0] += 1
    if _ticks[0] == 10:
        unreal.unregister_slate_post_tick_callback(_handle)
        build_all()


_handle = unreal.register_slate_post_tick_callback(_on_tick)
