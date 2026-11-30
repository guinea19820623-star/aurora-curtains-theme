import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { STILL } from './still.js'

// 極光 / Aurora Curtains: curtains of aurora in a starry night sky, played on the GPU by ./aurora.ts over a still Svg of its
// first frame. Above the prompt, one button a palette (green, violet, crimson, rainbow): the colours fade from one to the next,
// and the app's own colours follow. "Dance" at the far right starts a substorm, as does a click on the bare sky.
// The palette is remembered across sessions.

type Palette = 'green' | 'violet' | 'crimson' | 'rainbow'
// 按鈕用英文；描述、替代文字用中文
const PALETTES: { id: Palette; label: string; accent: string; surface: string; describe: string; alt: string }[] = [
  {
    id: 'green',
    label: 'Green',
    accent: '#5fe0a0',
    surface: '#0b1519',
    describe: '綠色極光（最常見的氧原子綠光）',
    alt: '夜空裡綠色的極光光簾飄動，上緣淡成暗紅，星星閃爍',
  },
  {
    id: 'violet',
    label: 'Violet',
    accent: '#8fb8ff',
    surface: '#0e1226',
    describe: '夢幻紫藍極光',
    alt: '夜空裡青藍、紫、粉紅的極光光簾飄動，星星閃爍',
  },
  {
    id: 'crimson',
    label: 'Crimson',
    accent: '#ff7a86',
    surface: '#160d17',
    describe: '罕見的紅色極光',
    alt: '夜空裡深紅色的極光光簾飄動，星星閃爍',
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    accent: '#f29ad8',
    surface: '#130f20',
    describe: '七彩極光（強烈磁暴時才看得到）',
    alt: '夜空裡粉紅、黃、綠、青、紫交織的七彩極光光簾飄動，顏色慢慢流轉，星星閃爍',
  },
]

const SCENE = 'aurora-curtains'

const COLORS = Object.fromEntries(
  PALETTES.map(p => [
    p.id,
    makeColors({
      label: '極光',
      id: SCENE,
      only: 'dark',
      roles: { accent: p.accent, danger: '#e2585d', success: '#6fae86', warning: '#d9a650', pro: '#a993e6' },
      dark: {
        gray: {
          anchors: {
            'surface-0': p.surface,
            'text-primary': '#eaeef8',
            'text-secondary': '#c3c9dc',
            'text-muted': '#9aa2ba',
          },
        },
      },
    }),
  ]),
) as Record<Palette, ReturnType<typeof makeColors>>

const lookFor = (palette: Palette): ThemeSetArgs => ({
  colors: COLORS[palette].theme,
  // A light frost, so the aurora's colour still shows through the panels.
  backdrop: { scene: SCENE, glass: { blur: 18, opacity: 0.5 } },
  overrideColorScheme: 'dark',
})

// palette: the one on show; burst: counts substorms started by hand (the shader starts one when it changes);
// active: whether this theme stands
type Show = { palette: Palette; burst: number; active: boolean }

const isMine = (args: ThemeSetArgs) => {
  const b = args.backdrop

  return typeof b === 'object' && b !== null && 'scene' in b && b.scene === SCENE
}

const isPalette = (v: unknown): v is Palette => v === 'green' || v === 'violet' || v === 'crimson' || v === 'rainbow'

function follow($: EngineInterface, st: Show, active: boolean) {
  if (st.active !== active) {
    st.active = active
    $.ui.invalidate('ui.render')
  }
}

async function choose($: EngineInterface, st: Show, palette: Palette) {
  if (st.palette === palette) {
    return
  }
  st.palette = palette
  $.ui.invalidate('ui.render')
  await $.store.set('palette', palette).catch(() => undefined)
  await $.theme.set(lookFor(palette))
}

function dance($: EngineInterface, st: Show) {
  st.burst = (st.burst + 1) % 200
  $.ui.invalidate('ui.render')
}

export const register: Register = (on) => {
  const st: Show = { palette: 'violet', burst: 0, active: false }

  // Every theme set, heard or made, takes the next number, and only the newest one
  // that was not refused decides whether this theme stands: when two mods start at
  // once, the answer to an older set can come back after a newer one was heard.
  let sets = 0
  let decided = 0

  on('theme.set', async ($, e, next) => {
    const turn = ++sets
    const result = await next(e)

    if (!('deny' in result) && turn > decided) {
      decided = turn
      follow($, st, isMine(e))
    }

    return result
  })

  on('theme.clear', async ($, e, next) => {
    const turn = ++sets
    const result = await next(e)

    if (!('deny' in result) && turn > decided) {
      decided = turn
      follow($, st, false)
    }

    return result
  })

  on('session.start', async ($, e, next) => {
    const saved = await $.store.get('palette').catch(() => undefined)

    if (isPalette(saved)) {
      st.palette = saved
    }

    const unpainted = COLORS[st.palette].problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    for (const p of PALETTES) {
      await $.command.register({ name: `aurora-${p.id}`, description: `換成${p.describe}` })
    }
    await $.command.register({ name: 'aurora-dance', description: '讓極光爆發、舞動一陣子（亞暴）' })
    const turn = ++sets
    const set = await $.theme.set(lookFor(st.palette))

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }
    // The mod's own set may not pass through its own theme.set hook; if it did, or a newer set
    // was heard meanwhile, that one has decided already.
    if (turn > decided) {
      decided = turn
      follow($, st, set.isDrawn || set.requestId !== undefined)
    }

    return next(e)
  })

  for (const p of PALETTES) {
    on('command.run', { command: `aurora-${p.id}` }, async $ => {
      if (!st.active) {
        return { text: '現在用的不是極光外觀。' }
      }
      await choose($, st, p.id)

      return { text: `${p.describe}。` }
    })
  }

  on('command.run', { command: 'aurora-dance' }, async $ => {
    if (!st.active) {
      return { text: '現在用的不是極光外觀。' }
    }
    dance($, st)

    return { text: '極光開始舞動。' }
  })

  // A click on the bare sky starts a substorm too.
  on('ui.pointer', ($, e, next) => {
    if (e.scene === SCENE && st.active) {
      dance($, st)
    }

    return next(e)
  })

  // 輸入框上方：左邊是三種極光，最右邊是 Dance
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (!st.active || e.surface !== 'desktop' || e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" justifyContent="space-between" width="100%">
        <Box flexDirection="row" gap="md">
          {PALETTES.map(p => <Button key={`aurora-${p.id}`} label={p.label} onPress={() => void choose($, st, p.id)} />)}
        </Box>
        <Button key="aurora-dance" label="Dance" onPress={() => dance($, st)} />
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE) {
      return next(e)
    }

    const { Shader, Svg } = $.ui.resolve(e)
    const p = PALETTES.find(x => x.id === st.palette) ?? PALETTES[1]!
    const still = <Svg source={STILL[p.id]} alt={p.alt} />

    // An app from before shaders gives no Shader: the still Svg is the whole scene.
    if (Shader === undefined) {
      return still
    }

    return (
      <Shader
        module="./aurora.ts"
        values={{
          green: p.id === 'green' ? 1 : 0,
          violet: p.id === 'violet' ? 1 : 0,
          crimson: p.id === 'crimson' ? 1 : 0,
          rainbow: p.id === 'rainbow' ? 1 : 0,
          burst: st.burst,
        }}
      >
        {still}
      </Shader>
    )
  })
}
