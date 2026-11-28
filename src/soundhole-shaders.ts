export const surfaceVertex = /* glsl */ `
  varying vec3 surface;

  void main() {
    vec4 positionInScene = modelMatrix * vec4(position, 1.0);
    surface = positionInScene.xyz;
    gl_Position = projectionMatrix * viewMatrix * positionInScene;
  }
`;

const grain = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  float spruce(vec2 p) {
    float across = abs(p.x) + 0.006 * sin(p.y * 4.1) + 0.002 * sin(p.y * 15.0);
    float bands = noise(vec2(across * 87.0, p.y * 0.58));
    float fibers = noise(vec2(across * 255.0, p.y * 3.0));
    return 0.61 * bands + 0.39 * fibers;
  }

  float stringDistance(float x, float spacing) {
    float index = clamp(floor(x / spacing + 3.0), 0.0, 5.0);
    return x - spacing * (index - 2.5);
  }
`;

export const soundboardFragment = /* glsl */ `
  varying vec3 surface;
  uniform vec2 beatDirection;
  uniform float accent;
  uniform vec2 rosetteRadii;
  uniform float progress;
  uniform vec2 stringEnds;
  uniform vec2 stringSpacing;

  ${grain}

  float band(float r, float inner, float outer, float aa) {
    return smoothstep(inner - aa, inner + aa, r) *
           (1.0 - smoothstep(outer - aa, outer + aa, r));
  }

  void main() {
    vec2 p = surface.xy;
    float r = length(p);
    float inlay = mix(0.584, 0.751, (r - rosetteRadii.x) / (rosetteRadii.y - rosetteRadii.x));
    float aa = fwidth(inlay) * 0.55;
    float g = spruce(p);
    vec3 wood = mix(vec3(0.34, 0.155, 0.052), vec3(0.78, 0.49, 0.216), g);
    float seam = 1.0 - smoothstep(0.0, aa, abs(p.x));
    wood *= 1.0 - 0.12 * seam;

    vec3 rosewood = vec3(0.074, 0.024, 0.013);
    vec3 maple = vec3(0.77, 0.55, 0.30);
    vec3 ebony = vec3(0.025, 0.013, 0.010);
    vec3 red = vec3(0.36, 0.087, 0.046);

    wood = mix(wood, rosewood, band(inlay, 0.584, 0.751, aa));
    float keys = band(inlay, 0.596, 0.604, aa) + band(inlay, 0.730, 0.738, aa);
    wood = mix(wood, maple, keys * 0.82);

    // The mosaic is laid in small tiles across eight concentric rows.
    float sector = (atan(p.y, p.x) + 3.14159265) * (224.0 / 6.2831853);
    float row = (inlay - 0.615) * (8.0 / 0.104);
    float tile = floor(sector);
    float course = floor(row);
    float chevron = abs(course - 3.5);
    float motif = mod(tile + floor(chevron), 8.0);
    vec3 mosaic = mix(ebony, red, step(3.0, motif));
    mosaic = mix(mosaic, maple, 1.0 - step(2.0, motif));
    mosaic *= 0.86 + 0.23 * hash(vec2(tile, course));
    wood = mix(wood, mosaic, band(inlay, 0.615, 0.719, aa));

    float keyLight = exp(-2.4 * dot(p - vec2(-0.40, 0.54), p - vec2(-0.40, 0.54)));
    float varnish = exp(-11.0 * pow(abs(p.x + 0.43 - p.y * 0.28), 2.0)) *
                    clamp(0.64 + 0.25 * p.y, 0.0, 1.0);
    wood *= 0.87 + 0.21 * keyLight - 0.11 * smoothstep(0.7, 1.4, r);
    wood += vec3(0.13, 0.09, 0.052) * varnish;

    float angularDistance = acos(clamp(dot(p / max(r, 0.001), beatDirection), -1.0, 1.0));
    float waveFront = (angularDistance - progress * 2.75) / (0.19 + progress * 0.20);
    float glint = exp(-waveFront * waveFront) * (1.0 - progress);
    wood += vec3(0.75, 0.38, 0.10) * glint * accent * band(inlay, 0.579, 0.767, aa);
    float along = clamp((p.y - stringEnds.x) / (stringEnds.y - stringEnds.x), 0.0, 1.0);
    float spacing = mix(stringSpacing.x, stringSpacing.y, along);
    float shadow = exp(-pow(abs(stringDistance(p.x + 0.011 + 0.004 * p.y, spacing)) / 0.006, 2.0));
    float belowStrings = step(stringEnds.x, p.y) * step(p.y, stringEnds.y);
    wood *= 1.0 - 0.20 * shadow * belowStrings;

    gl_FragColor = vec4(wood, 1.0);
    #include <colorspace_fragment>
  }
`;

export const cavityFragment = /* glsl */ `
  varying vec3 surface;

  ${grain}

  void main() {
    vec2 p = surface.xy;
    float r = length(p);
    float depth = clamp(-surface.z / 0.15, 0.0, 1.0);
    float lowerEdge = clamp(0.5 - 0.5 * p.y / max(r, 0.01) + 0.15 * p.x, 0.0, 1.0);
    float rimLight = pow(lowerEdge, 1.8) * exp(-depth * 4.6);
    float bevel = 1.0 - smoothstep(0.06, 0.22, depth);

    vec2 ambientSpot = p - vec2(-0.18, -0.39);
    float bounce = exp(-12.0 * dot(ambientSpot, ambientSpot));
    vec3 color = vec3(0.0048, 0.0026, 0.0021) + vec3(0.016, 0.007, 0.002) * bounce;
    color += vec3(0.38, 0.185, 0.067) * rimLight * (0.72 + 0.42 * spruce(p));
    color += vec3(0.085, 0.038, 0.014) * bevel;

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export const stringsFragment = /* glsl */ `
  varying vec3 surface;
  uniform vec2 stringEnds;
  uniform vec2 stringSpacing;
  uniform float progress;
  uniform float vibration;

  ${grain}

  void main() {
    vec2 p = surface.xy;
    float along = clamp((p.y - stringEnds.x) / (stringEnds.y - stringEnds.x), 0.0, 1.0);
    float baseLine = stringDistance(p.x, mix(stringSpacing.x, stringSpacing.y, along));
    float phase = (p.x - baseLine) * 15.0;
    float envelope = (1.0 - progress) * (1.0 - progress);
    float offset = vibration * envelope * sin(along * 3.14159265) *
                   sin(progress * 22.0 + phase);
    float bass = step(p.x, 0.0);
    float line = baseLine - offset;
    float thickness = mix(0.0019, 0.0032, bass);
    float aa = fwidth(p.x) * 0.75;
    float coverage = 1.0 - smoothstep(thickness - aa, thickness + aa, abs(line));
    float shine = 1.0 - smoothstep(0.0, thickness + aa, abs(line + 0.0011));
    float winding = 0.5 + 0.5 * sin(p.y * 900.0);
    float contrast = mix(0.29, 1.0, smoothstep(0.16, 0.47, abs(p.y)));
    vec3 color = mix(vec3(0.47, 0.36, 0.22), vec3(0.93, 0.81, 0.63), shine);
    color *= 1.0 - 0.22 * bass * winding;

    float shadow = (1.0 - smoothstep(0.003, 0.010, abs(line + 0.008))) * 0.19;
    gl_FragColor = vec4(mix(vec3(0.04, 0.019, 0.008), color, coverage),
                       max(shadow, coverage * contrast * mix(0.57, 0.84, bass)));
    #include <colorspace_fragment>
  }
`;

export const darkWoodFragment = /* glsl */ `
  varying vec3 surface;
  uniform vec3 woodColor;
  uniform float grainAxis;

  ${grain}

  void main() {
    vec2 p = mix(surface.xy, surface.yx, grainAxis);
    float grain = spruce(p);
    float shine = exp(-2.7 * dot(surface.xy - vec2(-0.28, 0.96),
                                surface.xy - vec2(-0.28, 0.96)));
    gl_FragColor = vec4(woodColor * (0.76 + 0.52 * grain + 0.16 * shine), 1.0);
    #include <colorspace_fragment>
  }
`;
