# 共享自行车接入

入口为 `./index.js`，只依赖 Three.js 和本目录模块。骑行组件负责挂载、可见性、碰撞和运动积分。

## 骑行

```js
import {makeCycle, ridePose} from './art/index.js'
import {avatarScale} from '../avatar/appearance.js'

const bike = makeCycle({color:'#19b8df'})
scene.add(bike.root)

// 每帧在 Avatar 的 actor.pose 和 Player 的位置、朝向更新后，渲染前执行。
bike.root.position.copy(model.position)
bike.root.quaternion.copy(model.quaternion)
bike.root.visible = frame.active
if (frame.active) bike.step(frame)
ridePose(actor, model, avatarScale(appearance), frame)
```

- `model` 是 PlayerAvatar 外层的 `modelRef.current`。车与它共用父坐标系、脚底原点和朝向，面朝局部 +Z。车放在角色缩放组外，1 场景单位等于 5 米。若把车直接挂在 model 下，车根保持单位变换，省略上面的两次复制。第一人称需要独立控制车身可见性时用同级挂载。
- `actor` 来自 `makeAvatar()`，与 Avatar 中的同一实例共享骨骼。骑行期间由角色控制器排除手势和手持物覆盖，保持角色可见。不要重复推进 `actor.pose`。独立驱动角色时可先用 `actor.pose(dt,0,false,null)` 保留眨眼和发梢动画。
- `frame` 包含 `pedal, wheel, turn, lean, lift, speed, dt, brake, active`。与同级 dynamics 的约定一致，弧度制，正转向及正侧倾向右，抬轮为正，车轮及曲柄正值前滚，速度单位为米每秒。角度已经累计，渲染端无需用 dt 再积分。抬轮与倾斜由模型和骨骼内部同步处理，外层只给地面位置和航向。
- 停车保持 active 为 true，速度绝对值从 0.85 降到 0.07 时左脚逐渐离开踏板，落在原点所在的水平地面。未采样独立的坡面或台阶高度。下车时用 `active:false` 调用一次并隐藏车。下一次常规 `actor.pose` 也会覆盖骑姿，步行比例、网格、骨长和 gait 均未修改。

## 临时评估

```js
const restore = ridePose(actor, model, scale, frame)
try {
  model.updateWorldMatrix(true, true)
  // 在这里读取骨骼世界坐标
} finally {
  restore()
  model.updateWorldMatrix(true, true)
}
```

恢复函数只用于当前帧，须在下次姿态计算前使用。正常渲染要保留骑姿至画面提交。若直接读取蒙皮矩阵，可在两次世界矩阵更新后分别调用 `actor.mesh.skeleton.update()`。

## 停放与卸载

`makeCycle({color,stand:true})` 的 root 是已换算场景单位的单个 Mesh，step 为空操作。按颜色复用 `root.geometry` 与 `root.material` 创建 InstancedMesh，实例矩阵只需要位置与朝向。停放版 3326 个三角形，骑行版 7092 个三角形、7 个网格。以上按单个主渲染通道计，不含阴影。

卸载时先移除根节点和所有引用同一资源的实例批次，释放 InstancedMesh，再调用对应的 `bike.dispose()` 一次。角色资源由原持有者管理。

## 单测

```sh
node --single-threaded --v8-pool-size=1 --test --test-concurrency=1 --test-isolation=none src/sz3/cycling/art/cycling.test.mjs
```

覆盖模型尺寸和资源释放、转向与滚动方向、后轴抬轮、真实角色抓握与脚底接触、头部朝向和步行恢复。接触点按骨骼局部偏移校验。服装遮挡、近景手指和实机帧率需在目标设备上复核。
