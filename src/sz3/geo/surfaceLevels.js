// u = 5m。分块道路、后备路网、街具与脚底共用。路缘仅高出板面 12.5 mm。
export const Y = Object.freeze({
  outer:-.05, ground:.039, park:.042, water:.046, minor:.05, major:.055,
  sidewalk:.06, paving:.075, curb:.0775,
  // GLB 标线桶仍编码在 .09。解码后和后备路网共同使用下面的表面标高。
  marking:.09, paint:.056, dash:.0555, zebra:.0593,
})
