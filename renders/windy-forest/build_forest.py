#!/usr/bin/env python3
"""
Procedural Sun-Drenched Windy Forest & Woodland Stream Scene Generator (Blender 4.0+ EEVEE).

Builds a lush 1080p 24fps (192-frame) cinematic forest environment with:
- Sculpted terrain with a meandering creek and mossy banks
- Multi-tiered procedural broadleaf (oak/birch) and conifer (pine/spruce) trees with instanced foliage
- Woodland ferns, tall grass clumps, moss-capped river rocks, and fallen mossy logs
- Animated gusting wind via Geometry Nodes & lightweight Displace modifiers (no cloth/soft-body)
- Undulating reflective stream water with Planar Reflection Probe + SSR
- Golden-hour lighting, volumetric god-rays, morning mist domain, bloom, and drifting pollen motes
- Stabilized cinematic dolly camera gliding along the water's edge

Usage:
  xvfb-run -a blender --background --python build_forest.py -- --mode qa
  xvfb-run -a blender --background --python build_forest.py -- --mode full
"""

import argparse
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise


# ---------------------------------------------------------------------------
# Scene Constants
# ---------------------------------------------------------------------------
FPS = 24
FRAME_START = 1
FRAME_END = 192
RES_X = 1920
RES_Y = 1080
SEED = 42


def creek_center_x(y: float) -> float:
    """Smooth meandering X centerline of the woodland creek as a function of Y."""
    return 2.1 * math.sin(0.058 * y + 0.2) + 0.85 * math.cos(0.115 * y - 0.6)


def creek_half_width(y: float) -> float:
    """Organic variation in stream half-width."""
    return 2.55 + 0.45 * math.sin(0.09 * y + 1.1) + 0.25 * math.cos(0.17 * y)


def terrain_height(x: float, y: float) -> float:
    """Procedural heightfield for riverbed, mossy banks, clearing, and framing hills."""
    cx = creek_center_x(y)
    hw = creek_half_width(y)
    dist = abs(x - cx)

    # Smooth S-curve transition from riverbed (-0.65) to bank (+0.45)
    t = max(0.0, min(1.0, (dist - (hw - 0.8)) / 2.6))
    smooth_t = t * t * (3.0 - 2.0 * t)
    base_z = -0.68 * (1.0 - smooth_t) + 0.42 * smooth_t

    # Gentle rise into wooded slopes away from the clearing
    slope_dist = max(0.0, dist - (hw + 4.5))
    hill_z = 0.085 * (slope_dist ** 1.32)

    # Background valley rise so the horizon is enclosed by forest
    back_rise = max(0.0, (y - 68.0) * 0.14)

    # Multi-scale organic undulations (suppressed right inside the riverbed)
    n1 = noise.noise(Vector((x * 0.07, y * 0.07, 1.3))) * 0.65
    n2 = noise.noise(Vector((x * 0.22, y * 0.22, 4.7))) * 0.18
    n3 = noise.noise(Vector((x * 0.65, y * 0.65, 9.1))) * 0.045

    bank_mask = smooth_t
    return base_z + hill_z + back_rise + (n1 + n2 + n3) * (0.18 + 0.82 * bank_mask)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name: str, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_object(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def set_smooth(mesh):
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def set_bsdf_input(bsdf, names, value):
    """Set a Principled BSDF input safely across Blender 3.6 / 4.0+."""
    if isinstance(names, str):
        names = [names]
    for name in names:
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = value
            return bsdf.inputs[name]
    return None


# ---------------------------------------------------------------------------
# Materials (Rich, Natural, Shaded for Golden-Hour EEVEE)
# ---------------------------------------------------------------------------
def create_terrain_material():
    mat = bpy.data.materials.new("Mat_MossyTerrain")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_xyz.inputs["Vector"])

    # Noise for organic moss vs loam patches
    noise_macro = nt.nodes.new("ShaderNodeTexNoise")
    noise_macro.inputs["Scale"].default_value = 0.22
    noise_macro.inputs["Detail"].default_value = 6.0
    noise_macro.inputs["Roughness"].default_value = 0.65
    nt.links.new(tex_coord.outputs["Object"], noise_macro.inputs["Vector"])

    noise_micro = nt.nodes.new("ShaderNodeTexNoise")
    noise_micro.inputs["Scale"].default_value = 2.8
    noise_micro.inputs["Detail"].default_value = 8.0
    noise_micro.inputs["Roughness"].default_value = 0.72
    nt.links.new(tex_coord.outputs["Object"], noise_micro.inputs["Vector"])

    # Moss color variation (rich sunlit moss to deep forest moss)
    moss_ramp = nt.nodes.new("ShaderNodeValToRGB")
    moss_ramp.color_ramp.elements[0].position = 0.28
    moss_ramp.color_ramp.elements[0].color = (0.045, 0.115, 0.025, 1.0)
    moss_ramp.color_ramp.elements[1].position = 0.74
    moss_ramp.color_ramp.elements[1].color = (0.145, 0.265, 0.042, 1.0)
    nt.links.new(noise_micro.outputs["Fac"], moss_ramp.inputs["Fac"])

    # Woodland loam / fallen needles / leaf litter
    loam_ramp = nt.nodes.new("ShaderNodeValToRGB")
    loam_ramp.color_ramp.elements[0].position = 0.25
    loam_ramp.color_ramp.elements[0].color = (0.055, 0.036, 0.020, 1.0)
    loam_ramp.color_ramp.elements[1].position = 0.75
    loam_ramp.color_ramp.elements[1].color = (0.135, 0.088, 0.045, 1.0)
    nt.links.new(noise_micro.outputs["Fac"], loam_ramp.inputs["Fac"])

    # Mix moss & loam using macro noise
    mix_land = nt.nodes.new("ShaderNodeMix")
    mix_land.data_type = "RGBA"
    nt.links.new(noise_macro.outputs["Fac"], mix_land.inputs["Factor"])
    nt.links.new(moss_ramp.outputs["Color"], mix_land.inputs[6])
    nt.links.new(loam_ramp.outputs["Color"], mix_land.inputs[7])

    # Wet riverbed pebbles & dark mud near Z <= 0.15
    wet_mask = nt.nodes.new("ShaderNodeMapRange")
    wet_mask.inputs["From Min"].default_value = -0.05
    wet_mask.inputs["From Max"].default_value = 0.28
    wet_mask.clamp = True
    nt.links.new(sep_xyz.outputs["Z"], wet_mask.inputs["Value"])

    river_col = nt.nodes.new("ShaderNodeValToRGB")
    river_col.color_ramp.elements[0].position = 0.3
    river_col.color_ramp.elements[0].color = (0.022, 0.024, 0.018, 1.0)
    river_col.color_ramp.elements[1].position = 0.7
    river_col.color_ramp.elements[1].color = (0.068, 0.058, 0.044, 1.0)
    nt.links.new(noise_micro.outputs["Fac"], river_col.inputs["Fac"])

    mix_final = nt.nodes.new("ShaderNodeMix")
    mix_final.data_type = "RGBA"
    nt.links.new(wet_mask.outputs["Result"], mix_final.inputs["Factor"])
    nt.links.new(river_col.outputs["Color"], mix_final.inputs[6])
    nt.links.new(mix_land.outputs[2], mix_final.inputs[7])

    # Ambient Occlusion darkening in crevices
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 1.4
    nt.links.new(mix_final.outputs[2], ao.inputs["Color"])

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.45
    nt.links.new(mix_final.outputs[2], mix_ao.inputs[6])
    nt.links.new(ao.outputs["AO"], mix_ao.inputs[7])
    nt.links.new(mix_ao.outputs[2], bsdf.inputs["Base Color"])

    # Roughness: glossy wet banks near water, matte moss/soil higher up
    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 1.0
    rough_map.inputs["To Min"].default_value = 0.22
    rough_map.inputs["To Max"].default_value = 0.88
    nt.links.new(wet_mask.outputs["Result"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    # Fine micro bump
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.08
    nt.links.new(noise_micro.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_water_material():
    """Animated reflective woodland creek water with crisp layered flowing noise ripples."""
    mat = bpy.data.materials.new("Mat_WoodlandWater")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Deep forest-emerald water with physical Fresnel reflections (no milky glare)
    bsdf.inputs["Base Color"].default_value = (0.002, 0.022, 0.020, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.032
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Metallic"].default_value = 0.0
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.55)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.22)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.025)

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    # Layer 1: Primary flowing current undulations
    map1 = nt.nodes.new("ShaderNodeMapping")
    map1.inputs["Scale"].default_value = (2.1, 0.85, 1.0)
    nt.links.new(tex_coord.outputs["Object"], map1.inputs["Vector"])

    drv_y1 = map1.inputs["Location"].driver_add("default_value", 1).driver
    drv_y1.expression = "frame * 0.045"

    noise1 = nt.nodes.new("ShaderNodeTexNoise")
    noise1.noise_dimensions = "4D"
    noise1.inputs["Scale"].default_value = 2.2
    noise1.inputs["Detail"].default_value = 5.0
    noise1.inputs["Roughness"].default_value = 0.55
    nt.links.new(map1.outputs["Vector"], noise1.inputs["Vector"])
    drv_w1 = noise1.inputs["W"].driver_add("default_value").driver
    drv_w1.expression = "frame * 0.020"

    # Layer 2: Fine cross-ripples & breeze shimmer
    map2 = nt.nodes.new("ShaderNodeMapping")
    map2.inputs["Scale"].default_value = (4.6, 2.8, 1.0)
    nt.links.new(tex_coord.outputs["Object"], map2.inputs["Vector"])
    drv_y2 = map2.inputs["Location"].driver_add("default_value", 1).driver
    drv_y2.expression = "frame * 0.075"
    drv_x2 = map2.inputs["Location"].driver_add("default_value", 0).driver
    drv_x2.expression = "frame * 0.016"

    noise2 = nt.nodes.new("ShaderNodeTexNoise")
    noise2.noise_dimensions = "4D"
    noise2.inputs["Scale"].default_value = 3.8
    noise2.inputs["Detail"].default_value = 5.0
    noise2.inputs["Roughness"].default_value = 0.58
    nt.links.new(map2.outputs["Vector"], noise2.inputs["Vector"])
    drv_w2 = noise2.inputs["W"].driver_add("default_value").driver
    drv_w2.expression = "frame * 0.034"

    mix_rip = nt.nodes.new("ShaderNodeMath")
    mix_rip.operation = "MULTIPLY_ADD"
    mix_rip.inputs[1].default_value = 0.42
    nt.links.new(noise2.outputs["Fac"], mix_rip.inputs[0])
    nt.links.new(noise1.outputs["Fac"], mix_rip.inputs[2])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.30
    bump.inputs["Distance"].default_value = 0.06
    nt.links.new(mix_rip.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_bark_material(name="Mat_Bark", tint=(0.14, 0.095, 0.062)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (4.0, 4.0, 1.0)
    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

    noise_bark = nt.nodes.new("ShaderNodeTexNoise")
    noise_bark.inputs["Scale"].default_value = 5.5
    noise_bark.inputs["Detail"].default_value = 8.0
    noise_bark.inputs["Roughness"].default_value = 0.72
    nt.links.new(mapping.outputs["Vector"], noise_bark.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (tint[0] * 0.42, tint[1] * 0.42, tint[2] * 0.42, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (tint[0] * 1.35, tint[1] * 1.3, tint[2] * 1.2, 1.0)
    nt.links.new(noise_bark.outputs["Fac"], ramp.inputs["Fac"])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])
    moss_fade = nt.nodes.new("ShaderNodeMapRange")
    moss_fade.inputs["From Min"].default_value = 0.3
    moss_fade.inputs["From Max"].default_value = 2.0
    moss_fade.inputs["To Min"].default_value = 0.45
    moss_fade.inputs["To Max"].default_value = 0.0
    moss_fade.clamp = True
    nt.links.new(sep.outputs["Z"], moss_fade.inputs["Value"])

    mix_moss = nt.nodes.new("ShaderNodeMix")
    mix_moss.data_type = "RGBA"
    nt.links.new(moss_fade.outputs["Result"], mix_moss.inputs["Factor"])
    nt.links.new(ramp.outputs["Color"], mix_moss.inputs[6])
    mix_moss.inputs[7].default_value = (0.065, 0.145, 0.032, 1.0)
    nt.links.new(mix_moss.outputs[2], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.90

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55
    bump.inputs["Distance"].default_value = 0.06
    nt.links.new(noise_bark.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_foliage_material(
    name: str,
    col_dark=(0.032, 0.115, 0.020, 1.0),
    col_light=(0.175, 0.325, 0.042, 1.0),
    subsurface=0.0,
    roughness=0.58,
):
    """Lush foliage shader with dappled hue variation and zero washed-out glare."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    obj_info = nt.nodes.new("ShaderNodeObjectInfo")
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    noise_var = nt.nodes.new("ShaderNodeTexNoise")
    noise_var.inputs["Scale"].default_value = 0.45
    noise_var.inputs["Detail"].default_value = 3.0
    nt.links.new(geom.outputs["Position"], noise_var.inputs["Vector"])

    mix_fac = nt.nodes.new("ShaderNodeMath")
    mix_fac.operation = "MULTIPLY_ADD"
    mix_fac.inputs[1].default_value = 0.55
    nt.links.new(noise_var.outputs["Fac"], mix_fac.inputs[0])
    nt.links.new(obj_info.outputs["Random"], mix_fac.inputs[2])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = col_dark
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = col_light
    nt.links.new(mix_fac.outputs["Value"], ramp.inputs["Fac"])

    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.22)

    return mat


def create_rock_material():
    """Wet river stone at waterline transitioning to moss-capped granite on top."""
    mat = bpy.data.materials.new("Mat_MossyRock")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_pos = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep_nrm = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_pos.inputs["Vector"])
    nt.links.new(geom.outputs["Normal"], sep_nrm.inputs["Vector"])

    noise_rock = nt.nodes.new("ShaderNodeTexNoise")
    noise_rock.inputs["Scale"].default_value = 3.2
    noise_rock.inputs["Detail"].default_value = 9.0
    noise_rock.inputs["Roughness"].default_value = 0.68
    nt.links.new(geom.outputs["Position"], noise_rock.inputs["Vector"])

    rock_ramp = nt.nodes.new("ShaderNodeValToRGB")
    rock_ramp.color_ramp.elements[0].position = 0.28
    rock_ramp.color_ramp.elements[0].color = (0.075, 0.078, 0.072, 1.0)
    rock_ramp.color_ramp.elements[1].position = 0.78
    rock_ramp.color_ramp.elements[1].color = (0.21, 0.195, 0.175, 1.0)
    nt.links.new(noise_rock.outputs["Fac"], rock_ramp.inputs["Fac"])

    # Darken wet rock near/below water (Z < 0.14)
    wet_map = nt.nodes.new("ShaderNodeMapRange")
    wet_map.inputs["From Min"].default_value = -0.02
    wet_map.inputs["From Max"].default_value = 0.18
    wet_map.clamp = True
    nt.links.new(sep_pos.outputs["Z"], wet_map.inputs["Value"])

    mix_wet = nt.nodes.new("ShaderNodeMix")
    mix_wet.data_type = "RGBA"
    nt.links.new(wet_map.outputs["Result"], mix_wet.inputs["Factor"])
    mix_wet.inputs[6].default_value = (0.032, 0.034, 0.030, 1.0)
    nt.links.new(rock_ramp.outputs["Color"], mix_wet.inputs[7])

    # Moss cap on upward-facing surfaces above water
    moss_up = nt.nodes.new("ShaderNodeMapRange")
    moss_up.inputs["From Min"].default_value = 0.52
    moss_up.inputs["From Max"].default_value = 0.82
    moss_up.clamp = True
    nt.links.new(sep_nrm.outputs["Z"], moss_up.inputs["Value"])

    moss_dry = nt.nodes.new("ShaderNodeMath")
    moss_dry.operation = "MULTIPLY"
    nt.links.new(moss_up.outputs["Result"], moss_dry.inputs[0])
    nt.links.new(wet_map.outputs["Result"], moss_dry.inputs[1])

    mix_moss = nt.nodes.new("ShaderNodeMix")
    mix_moss.data_type = "RGBA"
    nt.links.new(moss_dry.outputs["Value"], mix_moss.inputs["Factor"])
    nt.links.new(mix_wet.outputs[2], mix_moss.inputs[6])
    mix_moss.inputs[7].default_value = (0.068, 0.155, 0.030, 1.0)
    nt.links.new(mix_moss.outputs[2], bsdf.inputs["Base Color"])

    # Wet glossy waterline -> rougher dry rock/moss
    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 1.0
    rough_map.inputs["To Min"].default_value = 0.14
    rough_map.inputs["To Max"].default_value = 0.82
    nt.links.new(wet_map.outputs["Result"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.45
    bump.inputs["Distance"].default_value = 0.05
    nt.links.new(noise_rock.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_pollen_material():
    mat = bpy.data.materials.new("Mat_PollenMotes")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (1.0, 0.86, 0.52, 1.0)
    emit.inputs["Strength"].default_value = 4.2
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Procedural Geometry Builders (Lush, Organic, Low-Memory Instancing)
# ---------------------------------------------------------------------------
def build_terrain(col, mat_terrain):
    mesh = bpy.data.meshes.new("TerrainMesh")
    bm = bmesh.new()

    nx, ny = 140, 180
    x_min, x_max = -42.0, 42.0
    y_min, y_max = -10.0, 102.0

    verts = []
    for iy in range(ny):
        y = y_min + (y_max - y_min) * (iy / (ny - 1))
        row = []
        for ix in range(nx):
            x = x_min + (x_max - x_min) * (ix / (nx - 1))
            z = terrain_height(x, y)
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)

    for iy in range(ny - 1):
        for ix in range(nx - 1):
            bm.faces.new((
                verts[iy][ix],
                verts[iy][ix + 1],
                verts[iy + 1][ix + 1],
                verts[iy + 1][ix],
            ))

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)

    obj = bpy.data.objects.new("Terrain", mesh)
    obj.data.materials.append(mat_terrain)
    link_object(obj, col)
    return obj


def build_water_surface(col, mat_water):
    mesh = bpy.data.meshes.new("WaterMesh")
    bm = bmesh.new()

    nx, ny = 36, 160
    y_min, y_max = -10.0, 98.0

    verts = []
    for iy in range(ny):
        y = y_min + (y_max - y_min) * (iy / (ny - 1))
        cx = creek_center_x(y)
        hw = creek_half_width(y) + 1.8  # Extend cleanly under banks
        row = []
        for ix in range(nx):
            u = ix / (nx - 1)
            x = cx + (u * 2.0 - 1.0) * hw
            row.append(bm.verts.new((x, y, 0.0)))
        verts.append(row)

    for iy in range(ny - 1):
        for ix in range(nx - 1):
            bm.faces.new((
                verts[iy][ix],
                verts[iy][ix + 1],
                verts[iy + 1][ix + 1],
                verts[iy + 1][ix],
            ))

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)

    obj = bpy.data.objects.new("WoodlandCreek", mesh)
    obj.data.materials.append(mat_water)
    link_object(obj, col)
    return obj


def add_branch_tube(bm, points, radii, segments=6, mat_index=0):
    """Extrude a smooth tapering organic branch tube along 3D points."""
    rings = []
    for idx, (pt, rad) in enumerate(zip(points, radii)):
        if idx == 0:
            tangent = (points[1] - points[0]).normalized()
        elif idx == len(points) - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[idx + 1] - points[idx - 1]).normalized()

        up = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        side1 = tangent.cross(up).normalized()
        side2 = tangent.cross(side1).normalized()

        ring = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            offset = (side1 * math.cos(ang) + side2 * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segments):
            s_next = (s + 1) % segments
            f = bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))
            f.material_index = mat_index


def add_leaf_blade(bm, center: Vector, rot_mat: Matrix, length: float, width: float, mat_index=1):
    """Add a slightly arched diamond-oval 3D leaf blade (6 verts, 4 tris/2 quads)."""
    p0 = Vector((0.0, 0.0, 0.0))
    p_l = Vector((-width * 0.5, length * 0.42, length * 0.09))
    p_r = Vector((width * 0.5, length * 0.42, length * 0.09))
    p_mid = Vector((0.0, length * 0.48, length * 0.14))
    p_tip = Vector((0.0, length, -length * 0.06))

    v0 = bm.verts.new(center + rot_mat @ p0)
    vl = bm.verts.new(center + rot_mat @ p_l)
    vr = bm.verts.new(center + rot_mat @ p_r)
    vm = bm.verts.new(center + rot_mat @ p_mid)
    vt = bm.verts.new(center + rot_mat @ p_tip)

    for tri in ((v0, vr, vm), (v0, vm, vl), (vm, vr, vt), (vl, vm, vt)):
        f = bm.faces.new(tri)
        f.material_index = mat_index


def add_leaf_cluster(bm, center: Vector, radius: float, rng: random.Random, num_leaves=9, mat_index=1):
    """Add a lush 3D cluster of outward-angled broadleaf blades (never a sphere/cone)."""
    for _ in range(num_leaves):
        offset = Vector((
            rng.uniform(-radius, radius),
            rng.uniform(-radius, radius),
            rng.uniform(-radius * 0.65, radius * 0.75),
        ))
        rot = Euler((
            rng.uniform(-0.85, 0.85),
            rng.uniform(-0.75, 0.75),
            rng.uniform(0.0, math.tau),
        )).to_matrix()
        add_leaf_blade(
            bm,
            center + offset,
            rot,
            length=rng.uniform(0.32, 0.58),
            width=rng.uniform(0.18, 0.34),
            mat_index=mat_index,
        )


def build_broadleaf_tree_mesh(variant_idx: int, mat_bark, mat_leaves):
    """Build a realistic multi-branched woodland oak/beech tree with open airy canopy."""
    rng = random.Random(1000 + variant_idx * 77)
    mesh = bpy.data.meshes.new(f"BroadleafTree_{variant_idx}")
    bm = bmesh.new()

    height = rng.uniform(9.5, 13.5)
    base_rad = rng.uniform(0.34, 0.48)
    lean_x = rng.uniform(-0.55, 0.55)
    lean_y = rng.uniform(-0.55, 0.55)

    # Organic curved trunk with root flare
    trunk_pts = []
    trunk_rads = []
    steps = 9
    for i in range(steps):
        t = i / (steps - 1)
        z = -0.35 + t * (height * 0.72 + 0.35)
        x = lean_x * (t ** 1.4) + 0.22 * math.sin(t * 3.8 + variant_idx)
        y = lean_y * (t ** 1.4) + 0.18 * math.cos(t * 3.1 + variant_idx)
        flare = 1.45 if i == 0 else (1.12 if i == 1 else 1.0)
        rad = base_rad * flare * ((1.0 - t * 0.78) ** 0.9)
        trunk_pts.append(Vector((x, y, z)))
        trunk_rads.append(max(0.05, rad))

    add_branch_tube(bm, trunk_pts, trunk_rads, segments=7, mat_index=0)

    # Primary & secondary limbs + rich leaf clusters
    num_primary = rng.randint(6, 8)
    for b in range(num_primary):
        tb = rng.uniform(0.42, 0.96)
        idx_f = tb * (len(trunk_pts) - 1)
        i0 = min(int(idx_f), len(trunk_pts) - 2)
        frac = idx_f - i0
        start_pt = trunk_pts[i0].lerp(trunk_pts[i0 + 1], frac)
        start_rad = trunk_rads[i0] * rng.uniform(0.48, 0.65)

        az = (b / num_primary) * math.tau + rng.uniform(-0.35, 0.35)
        elev = rng.uniform(0.32, 0.85)
        b_len = rng.uniform(2.6, 4.4) * (1.15 - 0.35 * tb)

        dir_vec = Vector((
            math.cos(az) * math.cos(elev),
            math.sin(az) * math.cos(elev),
            math.sin(elev),
        ))

        b_pts = [start_pt]
        b_rads = [start_rad]
        cur = start_pt.copy()
        for s in range(1, 5):
            st = s / 4.0
            step_dir = (dir_vec + Vector((
                rng.uniform(-0.22, 0.22),
                rng.uniform(-0.22, 0.22),
                0.15 * (1.0 - st),
            ))).normalized()
            cur = cur + step_dir * (b_len * 0.26)
            b_pts.append(cur.copy())
            b_rads.append(max(0.025, start_rad * (1.0 - st * 0.78)))

        add_branch_tube(bm, b_pts, b_rads, segments=5, mat_index=0)

        # Sub-branches & canopy foliage tufts
        for sub_i in range(3):
            sub_origin = b_pts[rng.randint(2, 4)]
            sub_az = az + rng.uniform(-1.1, 1.1)
            sub_el = rng.uniform(0.05, 0.75)
            sub_len = rng.uniform(1.2, 2.2)
            sub_end = sub_origin + Vector((
                math.cos(sub_az) * math.cos(sub_el),
                math.sin(sub_az) * math.cos(sub_el),
                math.sin(sub_el),
            )) * sub_len
            sub_mid = sub_origin.lerp(sub_end, 0.5) + Vector((0, 0, rng.uniform(0.1, 0.35)))
            add_branch_tube(bm, [sub_origin, sub_mid, sub_end], [0.05, 0.032, 0.016], segments=4, mat_index=0)

            add_leaf_cluster(bm, sub_end, radius=0.95, rng=rng, num_leaves=13, mat_index=1)
            add_leaf_cluster(bm, sub_mid, radius=0.72, rng=rng, num_leaves=8, mat_index=1)

        # Terminal crown tuft on primary branch
        add_leaf_cluster(bm, b_pts[-1], radius=1.05, rng=rng, num_leaves=14, mat_index=1)

    # Upper crown filler clusters for natural dome silhouette
    top_pt = trunk_pts[-1]
    for _ in range(5):
        crown_pt = top_pt + Vector((
            rng.uniform(-1.8, 1.8),
            rng.uniform(-1.8, 1.8),
            rng.uniform(0.3, 2.2),
        ))
        add_leaf_cluster(bm, crown_pt, radius=1.1, rng=rng, num_leaves=13, mat_index=1)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_bark)
    mesh.materials.append(mat_leaves)
    return mesh


def add_pine_bough_sprays(bm, start_pt: Vector, end_pt: Vector, rng: random.Random, mat_index=1):
    """Populate a pine branch with feathery, layered 3D needle-frond sprays (NO cones)."""
    vec = end_pt - start_pt
    length = vec.length
    if length < 0.15:
        return
    fwd = vec.normalized()
    up = Vector((0, 0, 1))
    side = fwd.cross(up)
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    else:
        side.normalize()
    local_up = side.cross(fwd).normalized()

    num_sprays = max(5, int(length * 4.5))
    for i in range(num_sprays):
        t = 0.22 + 0.78 * (i / max(1, num_sprays - 1))
        pos = start_pt.lerp(end_pt, t)
        spray_len = rng.uniform(0.35, 0.72) * (1.15 - 0.5 * t)
        spray_w = spray_len * rng.uniform(0.32, 0.48)

        for sgn in (-1.0, 1.0):
            # Angled feathery needle-spray fan on both sides of the bough
            spray_dir = (
                fwd * 0.65
                + side * (sgn * rng.uniform(0.55, 0.85))
                + local_up * rng.uniform(-0.18, 0.28)
            ).normalized()
            s_side = spray_dir.cross(Vector((0, 0, 1)))
            if s_side.length < 1e-4:
                s_side = side
            else:
                s_side.normalize()
            s_up = s_side.cross(spray_dir).normalized()

            rot_mat = Matrix((s_side, spray_dir, s_up)).transposed()
            add_leaf_blade(bm, pos, rot_mat, length=spray_len, width=spray_w, mat_index=mat_index)

            # Secondary angled needle tuft for 3D volume
            rot_mat2 = rot_mat @ Euler((0.42 * sgn, 0.55 * sgn, 0.15)).to_matrix()
            add_leaf_blade(bm, pos + spray_dir * (spray_len * 0.22), rot_mat2, length=spray_len * 0.82, width=spray_w * 0.85, mat_index=mat_index)


def build_pine_tree_mesh(variant_idx: int, mat_bark, mat_needles):
    """Build a tall, organic Pacific-Northwest style pine/spruce with drooping feathery boughs."""
    rng = random.Random(2000 + variant_idx * 91)
    mesh = bpy.data.meshes.new(f"PineTree_{variant_idx}")
    bm = bmesh.new()

    height = rng.uniform(13.0, 18.5)
    base_rad = rng.uniform(0.28, 0.42)
    lean_x = rng.uniform(-0.35, 0.35)
    lean_y = rng.uniform(-0.35, 0.35)

    trunk_pts = []
    trunk_rads = []
    steps = 11
    for i in range(steps):
        t = i / (steps - 1)
        z = -0.35 + t * (height + 0.35)
        x = lean_x * t + 0.12 * math.sin(t * 4.2 + variant_idx)
        y = lean_y * t + 0.10 * math.cos(t * 3.5 + variant_idx)
        flare = 1.35 if i == 0 else 1.0
        rad = base_rad * flare * (1.0 - t * 0.90)
        trunk_pts.append(Vector((x, y, z)))
        trunk_rads.append(max(0.025, rad))

    add_branch_tube(bm, trunk_pts, trunk_rads, segments=6, mat_index=0)

    # Whorls of organic drooping branches from 24% to 96% height
    num_tiers = rng.randint(11, 14)
    for tier in range(num_tiers):
        tt = 0.24 + 0.72 * (tier / (num_tiers - 1))
        idx_f = tt * (len(trunk_pts) - 1)
        i0 = min(int(idx_f), len(trunk_pts) - 2)
        frac = idx_f - i0
        origin = trunk_pts[i0].lerp(trunk_pts[i0 + 1], frac)

        # Irregular silhouette (wider lower-mid, tapering softly to ragged crown)
        tier_profile = math.sin(math.pi * (1.0 - (tt - 0.20) / 0.85)) ** 0.72
        max_b_len = rng.uniform(2.6, 3.6) * max(0.22, tier_profile)
        branches_in_tier = rng.randint(4, 6) if tt < 0.82 else rng.randint(3, 4)

        for b in range(branches_in_tier):
            az = (b / branches_in_tier) * math.tau + tier * 0.75 + rng.uniform(-0.32, 0.32)
            b_len = max_b_len * rng.uniform(0.72, 1.18)

            # Droop down in middle, sweep gracefully upward at tip
            dir_xy = Vector((math.cos(az), math.sin(az), 0.0))
            p0 = origin
            p1 = origin + dir_xy * (b_len * 0.45) + Vector((0, 0, -b_len * 0.14 + (tt - 0.5) * 0.25))
            p2 = origin + dir_xy * b_len + Vector((0, 0, -b_len * 0.04 + (tt - 0.4) * 0.38))

            add_branch_tube(bm, [p0, p1, p2], [0.055 * (1.0 - tt * 0.5), 0.032, 0.014], segments=4, mat_index=0)
            add_pine_bough_sprays(bm, p0, p1, rng, mat_index=1)
            add_pine_bough_sprays(bm, p1, p2, rng, mat_index=1)

    # Feathery crown tip
    tip = trunk_pts[-1]
    add_pine_bough_sprays(bm, tip - Vector((0, 0, 0.7)), tip + Vector((0, 0, 0.65)), rng, mat_index=1)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_bark)
    mesh.materials.append(mat_needles)
    return mesh


def build_fern_mesh(variant_idx: int, mat_fern):
    """Build a lush woodland fern rosette with arched fronds and paired pinnae leaflets."""
    rng = random.Random(3000 + variant_idx * 41)
    mesh = bpy.data.meshes.new(f"Fern_{variant_idx}")
    bm = bmesh.new()

    num_fronds = rng.randint(9, 13)
    for f_idx in range(num_fronds):
        az = (f_idx / num_fronds) * math.tau + rng.uniform(-0.22, 0.22)
        frond_len = rng.uniform(0.72, 1.18)
        arch_h = rng.uniform(0.32, 0.58)
        dir_xy = Vector((math.cos(az), math.sin(az), 0.0))
        side_xy = Vector((-math.sin(az), math.cos(az), 0.0))

        num_pairs = 11
        for p in range(num_pairs):
            t = 0.14 + 0.84 * (p / (num_pairs - 1))
            r = t * frond_len
            # Graceful parabolic arch
            z = arch_h * math.sin(t * math.pi * 0.82) + 0.04
            stem_pt = dir_xy * r + Vector((0.0, 0.0, z))

            # Leaflet size envelope (widest in lower-middle, tapering to fine tip)
            env = math.sin(t * math.pi) ** 0.75
            leaf_l = 0.24 * env * (frond_len / 0.95)
            leaf_w = 0.068 * env

            # Tangent along frond arch
            dz_dr = (arch_h * 0.82 * math.pi / frond_len) * math.cos(t * math.pi * 0.82)
            fwd = (dir_xy + Vector((0, 0, dz_dr))).normalized()

            for sgn in (-1.0, 1.0):
                p_dir = (side_xy * sgn * 0.88 + fwd * 0.42 + Vector((0, 0, 0.12))).normalized()
                p_side = p_dir.cross(Vector((0, 0, 1)))
                if p_side.length < 1e-4:
                    p_side = fwd
                else:
                    p_side.normalize()
                p_up = p_side.cross(p_dir).normalized()
                rot_mat = Matrix((p_side, p_dir, p_up)).transposed()
                add_leaf_blade(bm, stem_pt, rot_mat, length=leaf_l, width=leaf_w, mat_index=0)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_fern)
    return mesh


def build_grass_clump_mesh(variant_idx: int, mat_grass):
    """Build a natural clump of curved, tapering woodland grass blades."""
    rng = random.Random(4000 + variant_idx * 53)
    mesh = bpy.data.meshes.new(f"GrassClump_{variant_idx}")
    bm = bmesh.new()

    num_blades = rng.randint(15, 21)
    for _ in range(num_blades):
        bx = rng.uniform(-0.18, 0.18)
        by = rng.uniform(-0.18, 0.18)
        az = rng.uniform(0.0, math.tau)
        h = rng.uniform(0.32, 0.82)
        bend = rng.uniform(0.14, 0.42)
        w0 = rng.uniform(0.018, 0.032)

        dir_xy = Vector((math.cos(az), math.sin(az), 0.0))
        side_xy = Vector((-math.sin(az), math.cos(az), 0.0))
        base = Vector((bx, by, -0.02))

        segs = 4
        prev_l = prev_r = None
        for s in range(segs + 1):
            t = s / segs
            pos = base + dir_xy * (bend * (t ** 1.85)) + Vector((0.0, 0.0, h * t * (1.0 - 0.18 * t * t)))
            w = w0 * (1.0 - t)
            if s < segs:
                vl = bm.verts.new(pos - side_xy * w)
                vr = bm.verts.new(pos + side_xy * w)
                if prev_l is not None:
                    bm.faces.new((prev_l, prev_r, vr, vl))
                prev_l, prev_r = vl, vr
            else:
                vt = bm.verts.new(pos)
                bm.faces.new((prev_l, prev_r, vt))

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_grass)
    return mesh


def build_rock_mesh(variant_idx: int, mat_rock):
    """Build an organic moss-ready river boulder."""
    rng = random.Random(5000 + variant_idx * 37)
    mesh = bpy.data.meshes.new(f"RiverRock_{variant_idx}")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)

    sx = rng.uniform(0.85, 1.45)
    sy = rng.uniform(0.75, 1.35)
    sz = rng.uniform(0.45, 0.78)
    seed_off = Vector((rng.uniform(-10, 10), rng.uniform(-10, 10), rng.uniform(-10, 10)))

    for v in bm.verts:
        p = v.co.copy()
        n1 = noise.noise(p * 1.35 + seed_off) * 0.28
        n2 = noise.noise(p * 3.1 + seed_off * 1.7) * 0.09
        p *= 1.0 + n1 + n2
        p.x *= sx
        p.y *= sy
        p.z *= sz
        if p.z < -0.15:
            p.z = -0.15 + (p.z + 0.15) * 0.35
        v.co = p

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_rock)
    return mesh


def build_fallen_log(col, location: Vector, rotation_z: float, length: float, radius: float, mat_bark):
    """Create a mossy fallen woodland log beside the stream."""
    mesh = bpy.data.meshes.new("FallenLogMesh")
    bm = bmesh.new()
    pts = []
    rads = []
    for i in range(9):
        t = i / 8.0
        pts.append(Vector((
            (t - 0.5) * length,
            0.15 * math.sin(t * 3.2),
            0.06 * math.cos(t * 2.5),
        )))
        rads.append(radius * (1.05 - 0.25 * t))
    add_branch_tube(bm, pts, rads, segments=10, mat_index=0)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    mesh.materials.append(mat_bark)

    obj = bpy.data.objects.new("FallenLog", mesh)
    obj.location = location
    obj.rotation_euler = (0.04, 0.08, rotation_z)
    link_object(obj, col)
    return obj


# ---------------------------------------------------------------------------
# Wind Animation via Geometry Nodes (Zero Cloth/Soft-Body Physics!)
# ---------------------------------------------------------------------------
def add_wind_tree_modifier(obj, wind_empty, strength=0.32, scale=0.14):
    """Add a smooth height-masked noise Displace wind modifier for tree branches/canopy."""
    # Ensure vertex group for height-based sway (roots fixed, upper branches sway)
    mesh = obj.data
    vg_name = "WindWeight"
    if vg_name not in obj.vertex_groups:
        vg = obj.vertex_groups.new(name=vg_name)
        max_z = max((v.co.z for v in mesh.vertices), default=10.0)
        min_z = 0.8
        span = max(1.0, max_z - min_z)
        for v in mesh.vertices:
            w = max(0.0, min(1.0, (v.co.z - min_z) / span))
            w = w * w  # Quadratic bend: stiff trunk base, flexible canopy
            if w > 0.001:
                vg.add([v.index], w, "REPLACE")

    tex_name = "Tex_TreeWind"
    if tex_name not in bpy.data.textures:
        tex = bpy.data.textures.new(tex_name, type="CLOUDS")
        tex.noise_scale = 3.8
        tex.noise_depth = 2
    else:
        tex = bpy.data.textures[tex_name]

    mod = obj.modifiers.new("WindGust", type="DISPLACE")
    mod.texture = tex
    mod.texture_coords = "OBJECT"
    mod.texture_coords_object = wind_empty
    mod.direction = "X"
    mod.vertex_group = vg_name
    mod.strength = strength
    mod.mid_level = 0.5

    # Gusting strength driver (smooth natural wind surges)
    drv = mod.driver_add("strength").driver
    drv.expression = f"{strength:.3f} * (0.65 + 0.45 * sin(frame * 0.065) + 0.22 * sin(frame * 0.14 + 1.2))"


def create_foliage_wind_scatter_geonodes(
    name: str,
    instance_collection,
    points_data: list,
    wind_amp: float = 0.24,
    wind_freq: float = 0.28,
    col=None,
):
    """
    Create a single point-cloud mesh holding exact placement transforms (position, scale, rot_z)
    and a Geometry Nodes modifier that instances the collection and animates natural gusting
    wind sway across the entire forest floor with minimal memory.
    """
    mesh = bpy.data.meshes.new(f"{name}_PointsMesh")
    bm = bmesh.new()
    for pos, _scale, _rz in points_data:
        bm.verts.new(pos)
    bm.to_mesh(mesh)
    bm.free()

    # Store per-point scale & random yaw as vertex attributes
    scale_attr = mesh.attributes.new(name="inst_scale", type="FLOAT", domain="POINT")
    scale_attr.data.foreach_set("value", [p[1] for p in points_data])

    rot_attr = mesh.attributes.new(name="inst_rotz", type="FLOAT", domain="POINT")
    rot_attr.data.foreach_set("value", [p[2] for p in points_data])

    obj = bpy.data.objects.new(name, mesh)
    if col is not None:
        link_object(obj, col)

    mod = obj.modifiers.new("WindScatterGN", type="NODES")
    ng = bpy.data.node_groups.new(f"GN_{name}", "GeometryNodeTree")
    mod.node_group = ng

    # Blender 4.0 interface API
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes = ng.nodes
    links = ng.links

    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # Collection Info (pick instances randomly)
    col_info = nodes.new("GeometryNodeCollectionInfo")
    col_info.inputs["Collection"].default_value = instance_collection
    col_info.inputs["Separate Children"].default_value = True
    col_info.inputs["Reset Children"].default_value = True

    # Read custom attributes
    n_scale = nodes.new("GeometryNodeInputNamedAttribute")
    n_scale.data_type = "FLOAT"
    n_scale.inputs["Name"].default_value = "inst_scale"

    n_rotz = nodes.new("GeometryNodeInputNamedAttribute")
    n_rotz.data_type = "FLOAT"
    n_rotz.inputs["Name"].default_value = "inst_rotz"

    comb_scale = nodes.new("ShaderNodeCombineXYZ")
    links.new(n_scale.outputs["Attribute"], comb_scale.inputs["X"])
    links.new(n_scale.outputs["Attribute"], comb_scale.inputs["Y"])
    links.new(n_scale.outputs["Attribute"], comb_scale.inputs["Z"])

    # Animated 4D Noise driven by world position + frame for travelling wind gusts!
    n_pos = nodes.new("GeometryNodeInputPosition")
    n_time = nodes.new("GeometryNodeInputSceneTime")

    # Offset position along wind direction so gusts visibly roll across the banks
    wind_shift = nodes.new("ShaderNodeVectorMath")
    wind_shift.operation = "ADD"
    comb_shift = nodes.new("ShaderNodeCombineXYZ")
    mult_tx = nodes.new("ShaderNodeMath")
    mult_tx.operation = "MULTIPLY"
    mult_tx.inputs[1].default_value = -1.6
    links.new(n_time.outputs["Seconds"], mult_tx.inputs[0])
    links.new(mult_tx.outputs["Value"], comb_shift.inputs["X"])

    mult_ty = nodes.new("ShaderNodeMath")
    mult_ty.operation = "MULTIPLY"
    mult_ty.inputs[1].default_value = -0.85
    links.new(n_time.outputs["Seconds"], mult_ty.inputs[0])
    links.new(mult_ty.outputs["Value"], comb_shift.inputs["Y"])

    links.new(n_pos.outputs["Position"], wind_shift.inputs[0])
    links.new(comb_shift.outputs["Vector"], wind_shift.inputs[1])

    noise_wind = nodes.new("ShaderNodeTexNoise")
    noise_wind.noise_dimensions = "4D"
    noise_wind.inputs["Scale"].default_value = wind_freq
    noise_wind.inputs["Detail"].default_value = 2.0
    links.new(wind_shift.outputs["Vector"], noise_wind.inputs["Vector"])

    mult_w = nodes.new("ShaderNodeMath")
    mult_w.operation = "MULTIPLY"
    mult_w.inputs[1].default_value = 0.55
    links.new(n_time.outputs["Seconds"], mult_w.inputs[0])
    links.new(mult_w.outputs["Value"], noise_wind.inputs["W"])

    # Global gust envelope: 0.55 + 0.45 * sin(t * 1.45)
    gust_mul = nodes.new("ShaderNodeMath")
    gust_mul.operation = "MULTIPLY"
    gust_mul.inputs[1].default_value = 1.45
    links.new(n_time.outputs["Seconds"], gust_mul.inputs[0])

    gust_sin = nodes.new("ShaderNodeMath")
    gust_sin.operation = "SINE"
    links.new(gust_mul.outputs["Value"], gust_sin.inputs[0])

    gust_env = nodes.new("ShaderNodeMath")
    gust_env.operation = "MULTIPLY_ADD"
    gust_env.inputs[1].default_value = 0.45
    gust_env.inputs[2].default_value = 0.65
    links.new(gust_sin.outputs["Value"], gust_env.inputs[0])

    # Tilt X & Y from noise centered around 0.5, biased slightly downwind
    sub_half = nodes.new("ShaderNodeMath")
    sub_half.operation = "SUBTRACT"
    sub_half.inputs[1].default_value = 0.42
    links.new(noise_wind.outputs["Fac"], sub_half.inputs[0])

    mul_amp = nodes.new("ShaderNodeMath")
    mul_amp.operation = "MULTIPLY"
    mul_amp.inputs[1].default_value = wind_amp
    links.new(sub_half.outputs["Value"], mul_amp.inputs[0])

    tilt_y = nodes.new("ShaderNodeMath")
    tilt_y.operation = "MULTIPLY"
    links.new(mul_amp.outputs["Value"], tilt_y.inputs[0])
    links.new(gust_env.outputs["Value"], tilt_y.inputs[1])

    tilt_x = nodes.new("ShaderNodeMath")
    tilt_x.operation = "MULTIPLY"
    tilt_x.inputs[1].default_value = 0.45
    links.new(tilt_y.outputs["Value"], tilt_x.inputs[0])

    comb_rot = nodes.new("ShaderNodeCombineXYZ")
    links.new(tilt_x.outputs["Value"], comb_rot.inputs["X"])
    links.new(tilt_y.outputs["Value"], comb_rot.inputs["Y"])
    links.new(n_rotz.outputs["Attribute"], comb_rot.inputs["Z"])

    inst_on_pts = nodes.new("GeometryNodeInstanceOnPoints")
    inst_on_pts.inputs["Pick Instance"].default_value = True
    links.new(n_in.outputs["Geometry"], inst_on_pts.inputs["Points"])
    links.new(col_info.outputs["Instances"], inst_on_pts.inputs["Instance"])
    links.new(comb_rot.outputs["Vector"], inst_on_pts.inputs["Rotation"])
    links.new(comb_scale.outputs["Vector"], inst_on_pts.inputs["Scale"])

    links.new(inst_on_pts.outputs["Instances"], n_out.inputs["Geometry"])
    return obj


def build_pollen_motes(col, mat_pollen):
    """Create softly drifting sunlit pollen / dust motes using Geometry Nodes."""
    rng = random.Random(777)
    mesh = bpy.data.meshes.new("PollenPointsMesh")
    bm = bmesh.new()

    for _ in range(320):
        y = rng.uniform(2.5, 42.0)
        cx = creek_center_x(y)
        x = cx + rng.uniform(-7.5, 7.5)
        z = rng.uniform(0.35, 5.2)
        bm.verts.new((x, y, z))

    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("PollenMotes", mesh)
    link_object(obj, col)

    mod = obj.modifiers.new("PollenGN", type="NODES")
    ng = bpy.data.node_groups.new("GN_PollenMotes", "GeometryNodeTree")
    mod.node_group = ng
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes = ng.nodes
    links = ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")
    n_time = nodes.new("GeometryNodeInputSceneTime")
    n_pos = nodes.new("GeometryNodeInputPosition")

    noise_drift = nodes.new("ShaderNodeTexNoise")
    noise_drift.noise_dimensions = "4D"
    noise_drift.inputs["Scale"].default_value = 0.35
    links.new(n_pos.outputs["Position"], noise_drift.inputs["Vector"])

    mul_t = nodes.new("ShaderNodeMath")
    mul_t.operation = "MULTIPLY"
    mul_t.inputs[1].default_value = 0.22
    links.new(n_time.outputs["Seconds"], mul_t.inputs[0])
    links.new(mul_t.outputs["Value"], noise_drift.inputs["W"])

    sub_vec = nodes.new("ShaderNodeVectorMath")
    sub_vec.operation = "SUBTRACT"
    sub_vec.inputs[1].default_value = (0.38, 0.5, 0.48)
    links.new(noise_drift.outputs["Color"], sub_vec.inputs[0])

    scale_drift = nodes.new("ShaderNodeVectorMath")
    scale_drift.operation = "SCALE"
    scale_drift.inputs["Scale"].default_value = 1.6
    links.new(sub_vec.outputs["Vector"], scale_drift.inputs[0])

    set_pos = nodes.new("GeometryNodeSetPosition")
    links.new(n_in.outputs["Geometry"], set_pos.inputs["Geometry"])
    links.new(scale_drift.outputs["Vector"], set_pos.inputs["Offset"])

    ico = nodes.new("GeometryNodeMeshIcoSphere")
    ico.inputs["Radius"].default_value = 0.011
    ico.inputs["Subdivisions"].default_value = 1

    set_mat = nodes.new("GeometryNodeSetMaterial")
    set_mat.inputs["Material"].default_value = mat_pollen
    links.new(ico.outputs["Mesh"], set_mat.inputs["Geometry"])

    inst = nodes.new("GeometryNodeInstanceOnPoints")
    links.new(set_pos.outputs["Geometry"], inst.inputs["Points"])
    links.new(set_mat.outputs["Geometry"], inst.inputs["Instance"])
    links.new(inst.outputs["Instances"], n_out.inputs["Geometry"])

    return obj


# ---------------------------------------------------------------------------
# Atmosphere, Golden-Hour Lighting & Volumetric God-Rays
# ---------------------------------------------------------------------------
def setup_world_and_lighting(col):
    scene = bpy.context.scene

    # 1. Golden-Hour Sky World Shader (rich gold horizon + crisp morning blue zenith)
    world = bpy.data.worlds.new("GoldenForestWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.15
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])

    sky_ramp = nt.nodes.new("ShaderNodeValToRGB")
    sky_ramp.color_ramp.elements[0].position = 0.0
    sky_ramp.color_ramp.elements[0].color = (0.18, 0.14, 0.09, 1.0)
    e1 = sky_ramp.color_ramp.elements.new(0.11)
    e1.color = (1.0, 0.64, 0.25, 1.0)  # Warm golden-hour horizon
    e2 = sky_ramp.color_ramp.elements.new(0.28)
    e2.color = (0.36, 0.56, 0.82, 1.0)  # Crisp morning sky blue
    sky_ramp.color_ramp.elements[-1].position = 0.78
    sky_ramp.color_ramp.elements[-1].color = (0.09, 0.22, 0.48, 1.0)  # Deep zenith blue
    nt.links.new(sep.outputs["Z"], sky_ramp.inputs["Fac"])
    nt.links.new(sky_ramp.outputs["Color"], bg.inputs["Color"])

    # 2. Golden-Hour Primary Sun Lamp
    sun_data = bpy.data.lights.new("GoldenSun", type="SUN")
    sun_data.energy = 5.6
    sun_data.color = (1.0, 0.76, 0.44)
    sun_data.angle = math.radians(1.5)
    sun_data.use_shadow = True
    sun_data.shadow_cascade_max_distance = 110.0
    sun_data.shadow_cascade_count = 3
    sun_data.shadow_cascade_fade = 0.2
    sun_obj = bpy.data.objects.new("GoldenSun", sun_data)
    sun_obj.rotation_euler = (math.radians(73.0), math.radians(6.0), math.radians(152.0))
    link_object(sun_obj, col)

    # 3. Dedicated Volumetric Sun-Shaft Key Spot Light
    # Aimed through upper canopy gaps so crisp god-rays slice across the clearing
    spot_data = bpy.data.lights.new("GodRaySunSpot", type="SPOT")
    spot_data.energy = 300000.0
    spot_data.color = (1.0, 0.75, 0.36)
    spot_data.spot_size = math.radians(52.0)
    spot_data.spot_blend = 0.5
    spot_data.shadow_soft_size = 0.35
    spot_data.use_shadow = True
    if hasattr(spot_data, "shadow_buffer_clip_start"):
        spot_data.shadow_buffer_clip_start = 4.0
    spot_obj = bpy.data.objects.new("GodRaySunSpot", spot_data)
    spot_obj.location = (20.0, 62.0, 28.0)
    direction = Vector((-4.0, 22.0, 5.2)) - spot_obj.location
    spot_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_object(spot_obj, col)

    # 4. Subtle Cool Woodland Fill (deepens shadow color richness)
    fill_data = bpy.data.lights.new("CanopyBounceFill", type="AREA")
    fill_data.energy = 95.0
    fill_data.color = (0.48, 0.72, 0.96)
    fill_data.size = 24.0
    fill_data.use_shadow = False
    fill_obj = bpy.data.objects.new("CanopyBounceFill", fill_data)
    fill_obj.location = (-8.0, 18.0, 18.0)
    fill_obj.rotation_euler = (math.radians(15.0), math.radians(-22.0), 0.0)
    link_object(fill_obj, col)

    # 5. Localized Light Morning Mist Volumetric Domain (subtle, high-contrast god-rays)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 48.0, 10.5))
    mist_obj = bpy.context.active_object
    mist_obj.name = "MorningMistDomain"
    mist_obj.scale = (74.0, 84.0, 20.4)
    mist_obj.display_type = "WIRE"
    link_object(mist_obj, col)

    mat_mist = bpy.data.materials.new("Mat_MorningMist")
    mat_mist.use_nodes = True
    mnt = mat_mist.node_tree
    mnt.nodes.clear()

    m_out = mnt.nodes.new("ShaderNodeOutputMaterial")
    pvol = mnt.nodes.new("ShaderNodeVolumePrincipled")
    pvol.inputs["Color"].default_value = (1.0, 0.90, 0.74, 1.0)
    pvol.inputs["Anisotropy"].default_value = 0.74
    mnt.links.new(pvol.outputs["Volume"], m_out.inputs["Volume"])

    m_geom = mnt.nodes.new("ShaderNodeNewGeometry")
    m_sep = mnt.nodes.new("ShaderNodeSeparateXYZ")
    mnt.links.new(m_geom.outputs["Position"], m_sep.inputs["Vector"])

    # Height falloff: clear right at water surface, wispy mist through trunks & canopy
    z_fade = mnt.nodes.new("ShaderNodeMapRange")
    z_fade.inputs["From Min"].default_value = 0.3
    z_fade.inputs["From Max"].default_value = 16.0
    z_fade.inputs["To Min"].default_value = 0.95
    z_fade.inputs["To Max"].default_value = 0.15
    z_fade.clamp = True
    mnt.links.new(m_sep.outputs["Z"], z_fade.inputs["Value"])

    # Distance fade: keep foreground crisp, build light atmospheric depth in midground
    y_fade = mnt.nodes.new("ShaderNodeMapRange")
    y_fade.inputs["From Min"].default_value = 6.0
    y_fade.inputs["From Max"].default_value = 28.0
    y_fade.inputs["To Min"].default_value = 0.25
    y_fade.inputs["To Max"].default_value = 1.0
    y_fade.clamp = True
    mnt.links.new(m_sep.outputs["Y"], y_fade.inputs["Value"])

    m_noise = mnt.nodes.new("ShaderNodeTexNoise")
    m_noise.inputs["Scale"].default_value = 0.07
    m_noise.inputs["Detail"].default_value = 2.0
    mnt.links.new(m_geom.outputs["Position"], m_noise.inputs["Vector"])

    n_map = mnt.nodes.new("ShaderNodeMapRange")
    n_map.inputs["From Min"].default_value = 0.25
    n_map.inputs["From Max"].default_value = 0.75
    n_map.inputs["To Min"].default_value = 0.0024
    n_map.inputs["To Max"].default_value = 0.0078
    n_map.clamp = True
    mnt.links.new(m_noise.outputs["Fac"], n_map.inputs["Value"])

    zy_mul = mnt.nodes.new("ShaderNodeMath")
    zy_mul.operation = "MULTIPLY"
    mnt.links.new(z_fade.outputs["Result"], zy_mul.inputs[0])
    mnt.links.new(y_fade.outputs["Result"], zy_mul.inputs[1])

    dens_mul = mnt.nodes.new("ShaderNodeMath")
    dens_mul.operation = "MULTIPLY"
    mnt.links.new(zy_mul.outputs["Value"], dens_mul.inputs[0])
    mnt.links.new(n_map.outputs["Result"], dens_mul.inputs[1])
    mnt.links.new(dens_mul.outputs["Value"], pvol.inputs["Density"])

    mist_obj.data.materials.append(mat_mist)


# ---------------------------------------------------------------------------
# Cinematic Stabilized Dolly Camera
# ---------------------------------------------------------------------------
def setup_camera(col):
    cam_data = bpy.data.cameras.new("CinematicCamera")
    cam_data.lens = 35.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 250.0
    cam_data.dof.use_dof = False

    cam_obj = bpy.data.objects.new("CinematicCamera", cam_data)
    link_object(cam_obj, col)
    bpy.context.scene.camera = cam_obj

    target = bpy.data.objects.new("CameraTarget", None)
    link_object(target, col)

    track = cam_obj.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    sample_frames = list(range(FRAME_START, FRAME_END + 1, 8))
    if FRAME_END not in sample_frames:
        sample_frames.append(FRAME_END)

    for f in sample_frames:
        u = (f - FRAME_START) / float(FRAME_END - FRAME_START)
        y = 1.5 + 17.0 * u
        cx = creek_center_x(y)
        cam_x = cx - 0.55 + 0.35 * math.sin(u * math.pi)
        cam_z = 1.38 - 0.16 * u + 0.03 * math.sin(u * math.tau)

        cam_obj.location = (cam_x, y, cam_z)
        cam_obj.keyframe_insert(data_path="location", frame=f)

        ty = y + 18.0
        tx = creek_center_x(ty) * 0.85 + 0.6
        tz = 1.85 + 0.25 * u
        target.location = (tx, ty, tz)
        target.keyframe_insert(data_path="location", frame=f)

    for obj in (cam_obj, target):
        if obj.animation_data and obj.animation_data.action:
            for fc in obj.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "BEZIER"
                    kp.handle_left_type = "AUTO_CLAMPED"
                    kp.handle_right_type = "AUTO_CLAMPED"

    return cam_obj


# ---------------------------------------------------------------------------
# EEVEE Render Configuration
# ---------------------------------------------------------------------------
def configure_render_settings():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.frame_start = FRAME_START
    scene.frame_end = FRAME_END
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 15

    eevee = scene.eevee
    eevee.taa_render_samples = 4
    eevee.use_gtao = True
    eevee.gtao_distance = 1.4
    eevee.gtao_factor = 1.15

    eevee.use_bloom = True
    eevee.bloom_threshold = 0.90
    eevee.bloom_knee = 0.55
    eevee.bloom_radius = 6.0
    eevee.bloom_color = (1.0, 0.86, 0.62)
    eevee.bloom_intensity = 0.085

    eevee.use_ssr = True
    eevee.use_ssr_refraction = False
    eevee.use_ssr_halfres = True
    eevee.ssr_quality = 0.65
    eevee.ssr_max_roughness = 0.35
    eevee.ssr_thickness = 1.2
    eevee.ssr_border_fade = 0.04

    eevee.use_volumetric_lights = True
    eevee.use_volumetric_shadows = True
    eevee.volumetric_tile_size = "8"
    eevee.volumetric_samples = 32
    eevee.volumetric_start = 0.8
    eevee.volumetric_end = 90.0

    eevee.shadow_cube_size = "1024"
    eevee.shadow_cascade_size = "1024"
    eevee.use_soft_shadows = True
    if hasattr(eevee, "use_shadow_high_bitdepth"):
        eevee.use_shadow_high_bitdepth = False

    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
        scene.view_settings.look = "Medium High Contrast"
    scene.view_settings.exposure = 0.05
    scene.view_settings.gamma = 1.0


# ---------------------------------------------------------------------------
# Assemble Entire Forest Scene
# ---------------------------------------------------------------------------
def build_scene():
    clear_scene()
    rng = random.Random(SEED)

    col_env = get_or_create_collection("Environment")
    col_trees = get_or_create_collection("Trees")
    col_rocks = get_or_create_collection("Rocks")
    col_foliage = get_or_create_collection("Foliage")
    col_assets = get_or_create_collection("Assets_Hidden")
    col_assets.hide_render = True
    col_assets.hide_viewport = True

    # Materials
    mat_terrain = create_terrain_material()
    mat_water = create_water_material()
    mat_bark_oak = create_bark_material("Mat_OakBark", tint=(0.145, 0.10, 0.065))
    mat_bark_pine = create_bark_material("Mat_PineBark", tint=(0.16, 0.088, 0.055))
    mat_leaves_broad = create_foliage_material(
        "Mat_BroadleafFoliage",
        col_dark=(0.032, 0.135, 0.020, 1.0),
        col_light=(0.20, 0.35, 0.045, 1.0),
        roughness=0.58,
    )
    mat_needles_pine = create_foliage_material(
        "Mat_PineNeedles",
        col_dark=(0.015, 0.068, 0.018, 1.0),
        col_light=(0.065, 0.165, 0.038, 1.0),
        roughness=0.62,
    )
    mat_fern = create_foliage_material(
        "Mat_Fern",
        col_dark=(0.035, 0.150, 0.020, 1.0),
        col_light=(0.155, 0.320, 0.038, 1.0),
        roughness=0.64,
    )
    mat_grass = create_foliage_material(
        "Mat_TallGrass",
        col_dark=(0.055, 0.165, 0.024, 1.0),
        col_light=(0.22, 0.35, 0.052, 1.0),
        roughness=0.62,
    )
    mat_rock = create_rock_material()
    mat_pollen = create_pollen_material()

    # 1. Terrain & Water
    build_terrain(col_env, mat_terrain)
    build_water_surface(col_env, mat_water)

    # 2. Animated Wind Controller Empty (drives tree Displace modifiers)
    wind_empty = bpy.data.objects.new("WindController", None)
    link_object(wind_empty, col_env)
    wind_empty.location = (0.0, 0.0, 0.0)
    wind_empty.keyframe_insert(data_path="location", frame=FRAME_START)
    wind_empty.location = (18.0, 9.0, 3.0)
    wind_empty.keyframe_insert(data_path="location", frame=FRAME_END)
    for fc in wind_empty.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"

    # 3. Build Reusable Procedural Tree Prototypes (3 Broadleaf + 3 Pine)
    broadleaf_meshes = [build_broadleaf_tree_mesh(i, mat_bark_oak, mat_leaves_broad) for i in range(3)]
    pine_meshes = [build_pine_tree_mesh(i, mat_bark_pine, mat_needles_pine) for i in range(3)]

    # Place ~95 trees framing the creek clearing & creating canopy gaps for god-rays
    placed_trees = []

    def try_place_tree(x, y, is_pine, scale_range, lean_toward_creek=False):
        cx = creek_center_x(y)
        hw = creek_half_width(y)
        if abs(x - cx) < hw + 1.45:
            return False
        for px, py in placed_trees:
            if (x - px) ** 2 + (y - py) ** 2 < 10.5:
                return False
        z = terrain_height(x, y)
        mesh = rng.choice(pine_meshes if is_pine else broadleaf_meshes)
        obj = bpy.data.objects.new(f"{'Pine' if is_pine else 'Broadleaf'}_{len(placed_trees):03d}", mesh)
        sc = rng.uniform(*scale_range)
        obj.location = (x, y, z - 0.15)
        obj.scale = (sc, sc, sc * rng.uniform(0.92, 1.12))
        lean_y = rng.uniform(-0.07, 0.07)
        if lean_toward_creek:
            lean_y = 0.12 if x < cx else -0.12
        obj.rotation_euler = (rng.uniform(-0.05, 0.05), lean_y, rng.uniform(0.0, math.tau))
        link_object(obj, col_trees)
        # Apply wind sway to foreground/midground trees (where motion is visible)
        if y < 62.0:
            add_wind_tree_modifier(obj, wind_empty, strength=0.34 if not is_pine else 0.24)
        placed_trees.append((x, y))
        return True

    # Hero framing trees along both banks (with overhanging boughs)
    hero_spots = [
        (-4.8, 10.5, False, (0.95, 1.15), True),
        (6.4, 13.0, False, (0.95, 1.15), True),
        (-5.6, 19.5, True, (0.95, 1.15), False),
        (7.2, 22.0, False, (1.05, 1.25), True),
        (-6.2, 28.5, False, (1.05, 1.25), True),
        (6.8, 31.5, True, (1.0, 1.2), False),
        (-5.0, 38.0, True, (1.05, 1.25), False),
        (7.8, 40.5, False, (1.0, 1.2), True),
    ]
    for hx, hy, is_p, sr, lean in hero_spots:
        cx = creek_center_x(hy)
        try_place_tree(cx + hx, hy, is_p, sr, lean_toward_creek=lean)

    # Dense woodland forest surrounding the clearing & background
    for _ in range(380):
        y = rng.uniform(2.0, 92.0)
        cx = creek_center_x(y)
        side = rng.choice((-1.0, 1.0))
        # Leave a natural sunlit gap in the distant right-center upper canopy for god-rays
        offset = rng.uniform(4.4, 32.0)
        x = cx + side * offset
        if 42.0 < y < 74.0 and 1.0 < (x - cx) < 12.0 and rng.random() < 0.65:
            continue
        is_pine = rng.random() < 0.52
        try_place_tree(x, y, is_pine, (0.82, 1.32))
        if len(placed_trees) >= 108:
            break

    # Distant background valley treeline (encloses horizon behind the creek bend)
    for _ in range(140):
        y = rng.uniform(62.0, 95.0)
        x = rng.uniform(-24.0, 24.0)
        # Allow trees across the distant valley ridge (past the visible stream bend)
        if y < 68.0 and abs(x - creek_center_x(y)) < creek_half_width(y) + 1.5:
            continue
        for px, py in placed_trees:
            if (x - px) ** 2 + (y - py) ** 2 < 9.5:
                break
        else:
            is_pine = rng.random() < 0.62
            z = terrain_height(x, y)
            mesh = rng.choice(pine_meshes if is_pine else broadleaf_meshes)
            obj = bpy.data.objects.new(f"BgTree_{len(placed_trees):03d}", mesh)
            sc = rng.uniform(0.95, 1.45)
            obj.location = (x, y, z - 0.15)
            obj.scale = (sc, sc, sc * rng.uniform(0.95, 1.15))
            obj.rotation_euler = (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), rng.uniform(0.0, math.tau))
            link_object(obj, col_trees)
            placed_trees.append((x, y))
            if len(placed_trees) >= 145:
                break

    # 4. Moss-Capped River Rocks (breaking the creek surface & lining the banks)
    rock_meshes = [build_rock_mesh(i, mat_rock) for i in range(4)]

    # Stream rocks breaking the water surface
    for idx in range(34):
        y = rng.uniform(4.0, 56.0)
        cx = creek_center_x(y)
        hw = creek_half_width(y)
        x = cx + rng.uniform(-hw * 0.78, hw * 0.78)
        sc = rng.uniform(0.22, 0.68)
        obj = bpy.data.objects.new(f"StreamRock_{idx:02d}", rng.choice(rock_meshes))
        obj.location = (x, y, rng.uniform(-0.18, 0.04))
        obj.scale = (sc, sc * rng.uniform(0.8, 1.25), sc * rng.uniform(0.65, 1.05))
        obj.rotation_euler = (rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(0, math.tau))
        link_object(obj, col_rocks)

    # Bank boulders
    for idx in range(42):
        y = rng.uniform(3.0, 58.0)
        cx = creek_center_x(y)
        hw = creek_half_width(y)
        side = rng.choice((-1.0, 1.0))
        x = cx + side * (hw + rng.uniform(-0.2, 2.2))
        z = terrain_height(x, y)
        sc = rng.uniform(0.32, 0.95)
        obj = bpy.data.objects.new(f"BankRock_{idx:02d}", rng.choice(rock_meshes))
        obj.location = (x, y, z - 0.08 * sc)
        obj.scale = (sc, sc * rng.uniform(0.8, 1.25), sc * rng.uniform(0.65, 1.0))
        obj.rotation_euler = (rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), rng.uniform(0, math.tau))
        link_object(obj, col_rocks)

    # Fallen mossy logs along the banks
    log1_y = 14.5
    log1_x = creek_center_x(log1_y) - creek_half_width(log1_y) - 0.6
    build_fallen_log(col_rocks, Vector((log1_x, log1_y, terrain_height(log1_x, log1_y) + 0.14)), 0.52, 4.2, 0.24, mat_bark_oak)

    log2_y = 29.0
    log2_x = creek_center_x(log2_y) + creek_half_width(log2_y) + 0.9
    build_fallen_log(col_rocks, Vector((log2_x, log2_y, terrain_height(log2_x, log2_y) + 0.16)), -0.78, 4.8, 0.28, mat_bark_pine)

    # 5. Instanced Ferns & Tall Grass with Geometry Nodes Wind Sway
    col_fern_proto = get_or_create_collection("Proto_Ferns", col_assets)
    for i in range(3):
        f_mesh = build_fern_mesh(i, mat_fern)
        f_obj = bpy.data.objects.new(f"ProtoFern_{i}", f_mesh)
        link_object(f_obj, col_fern_proto)

    col_grass_proto = get_or_create_collection("Proto_Grass", col_assets)
    for i in range(3):
        g_mesh = build_grass_clump_mesh(i, mat_grass)
        g_obj = bpy.data.objects.new(f"ProtoGrass_{i}", g_mesh)
        link_object(g_obj, col_grass_proto)

    fern_pts = []
    for _ in range(260):
        y = rng.uniform(2.0, 62.0)
        cx = creek_center_x(y)
        hw = creek_half_width(y)
        side = rng.choice((-1.0, 1.0))
        x = cx + side * (hw + rng.uniform(0.35, 11.5))
        z = terrain_height(x, y)
        if z < 0.06:
            continue
        fern_pts.append((Vector((x, y, z - 0.03)), rng.uniform(0.75, 1.38), rng.uniform(0.0, math.tau)))

    create_foliage_wind_scatter_geonodes(
        "ForestFerns", col_fern_proto, fern_pts, wind_amp=0.22, wind_freq=0.24, col=col_foliage
    )

    grass_pts = []
    for _ in range(950):
        y = rng.uniform(1.5, 64.0)
        cx = creek_center_x(y)
        hw = creek_half_width(y)
        side = rng.choice((-1.0, 1.0))
        # Denser along the mossy water's edge
        d = hw + (rng.random() ** 1.65) * 12.5
        x = cx + side * d
        z = terrain_height(x, y)
        if z < 0.02:
            continue
        grass_pts.append((Vector((x, y, z - 0.03)), rng.uniform(0.72, 1.48), rng.uniform(0.0, math.tau)))

    create_foliage_wind_scatter_geonodes(
        "TallGrass", col_grass_proto, grass_pts, wind_amp=0.34, wind_freq=0.34, col=col_foliage
    )

    # 6. Drifting Pollen / Dust Motes
    build_pollen_motes(col_foliage, mat_pollen)

    # 7. World, Golden-Hour Lighting, Mist & Water Reflection Probe
    setup_world_and_lighting(col_env)

    # 8. Stabilized Cinematic Dolly Camera
    setup_camera(col_env)

    # 9. Render Settings
    configure_render_settings()


def render_frames(frame_list, output_dir):
    os.makedirs(output_dir, exist_ok=True)
    scene = bpy.context.scene
    for f in frame_list:
        scene.frame_set(f)
        scene.render.filepath = os.path.join(output_dir, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {scene.render.filepath}", flush=True)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build and render procedural windy forest scene.")
    parser.add_argument("--mode", choices=["build", "qa", "full"], default="qa")
    parser.add_argument("--save-blend", default="/home/antigravity/windy_forest.blend")
    parser.add_argument("--qa-dir", default="/home/antigravity/qa_frames")
    parser.add_argument("--out-dir", default="/home/antigravity/frames")
    return parser.parse_args(argv)


def main():
    args = parse_args()
    build_scene()
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=args.save_blend)
        print(f"Saved {args.save_blend}", flush=True)

    if args.mode == "qa":
        render_frames([1, 64, 128, 192], args.qa_dir)
    elif args.mode == "full":
        render_frames(list(range(FRAME_START, FRAME_END + 1)), args.out_dir)


if __name__ == "__main__":
    main()
