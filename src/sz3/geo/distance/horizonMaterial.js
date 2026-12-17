import {
  Color, CustomBlending, LessDepth, OneFactor, OneMinusSrcAlphaFactor,
  ShaderMaterial, SrcAlphaFactor, Vector3, Vector4,
} from 'three'

// Retain perspective x/y/w. Only remap the last part of the depth interval,
// monotonically approaching the active far plane. The small depth bias gives
// these exact OSM walls priority over their fully fogged tile counterparts.
const vertexShader = `
  attribute vec3 surface;
  uniform vec3 compression;
  varying vec3 world;
  varying vec3 face;
  void main() {
    world = position;
    face = surface;
    vec4 eye = modelViewMatrix * vec4(position, 1.);
    vec4 clip = projectionMatrix * eye;
    if (clip.w > compression.x) {
      clip.z = clip.w * (1. - compression.y / (clip.w - compression.z));
    }
    gl_Position = clip;
  }
`

const fragmentShader = `
  uniform vec3 haze;
  uniform float night;
  uniform vec4 bands;
  varying vec3 world;
  varying vec3 face;
  void main() {
    float d = length(world.xz - cameraPosition.xz);
    // Tile L1 drops shorter blocks before the last L2 towers. Transition
    // earlier for those streets. Never paint a wall from above its roof.
    vec2 range = mix(bands.xy, bands.zw, face.z);
    float coverage = smoothstep(range.x, range.y, d)
      * (1. - smoothstep(950., 1550., d))
      * smoothstep(0., 1.2, face.y - cameraPosition.y)
      * (1. - smoothstep(4., 14., cameraPosition.y));
    vec2 uv = vec2((world.x + world.z) * .38, world.y / .8);
    vec2 pixel = fwidth(uv);
    if (coverage <= .001) discard;

    float height = clamp(world.y / face.y, 0., 1.);
    float air = smoothstep(120., 1200., d);
    float light = face.x * (.87 + height * .23);
    vec3 day = vec3(.163, .264, .398) * light;
    vec3 dark = vec3(.014, .024, .064) * light;
    // Broad, low-contrast runs of glazing. Attenuate before the floor
    // spacing becomes subpixel. All coordinates are fixed to the street.
    float detail = (1. - smoothstep(.25, .94, max(pixel.x, pixel.y)))
                 * (1. - smoothstep(270., 600., d));
    float strip = smoothstep(.12, .32, fract(uv.y)) * (1. - smoothstep(.76, .96, fract(uv.y)));
    float window = step(.77, fract(dot(floor(uv), vec2(.61803, .41321))));
    day *= 1. - .085 * detail * (1. - strip);
    dark += vec3(.127, .095, .061) * detail * strip * window;
    vec3 tint = mix(day, dark, night);
    float mist = mix(.15, .72, air) + .09 * (1. - height);
    gl_FragColor = vec4(mix(tint, haze, mist), coverage);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function updateHorizonUniforms(u, camera, fog, night, reach) {
  const end = Math.min(reach, Math.max(.76 * reach, fog?.far ?? reach))
  const start = Math.max(62, .59 * end)
  const full = Math.max(start + 30, .94 * end)
  // High-tier L1 ends at a tile distance of 181. Allow a transition
  // through the partly visible last tile before the shorter buildings vanish.
  u.bands.value.set(Math.min(181, start), Math.min(275, full), start, full)
  // At eye distance k, join the ordinary projection with matching depth
  // and slope. Equivalent to projecting f - (f-k)^2 / (d-k + f-k).
  const { near: n, far: f } = camera
  const k = .78 * f
  u.compression.value.set(k, 2*n*(f-k)**2 / (f*(f-n)), k*k/f)
  u.night.value = night
  if (fog) u.haze.value.copy(fog.color)
}

export function createHorizonMaterial() {
  return new ShaderMaterial({
    name: 'Distant streets',
    uniforms: {
      compression: { value: new Vector3() }, bands: { value: new Vector4() },
      haze: { value: new Color() }, night: { value: 0 },
    },
    vertexShader, fragmentShader,
    // Draw after the opaque sky but before signs, glass and other transparency.
    // Depth writes keep rear blocks out of the foreground during the blend.
    depthTest: true, depthWrite: true, depthFunc: LessDepth,
    polygonOffset: true, polygonOffsetUnits: -4,
    blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  })
}
