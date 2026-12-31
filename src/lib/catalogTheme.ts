// Cores do cardápio a partir das duas que a loja escolhe no painel (principal e fundo). Os textos e cartões são
// calculados para continuarem legíveis com qualquer escolha. É a mesma conta do cardápio público (c2-web-cardapio,
// src/lib/theme.ts): mudou aqui, mude lá.

const HEX = /^#[0-9a-f]{6}$/i

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function catalogTheme(brand: string | null, background: string | null): Record<string, string> {
  const vars: Record<string, string> = {}

  if (brand) {
    vars['--brand'] = brand
    // Texto branco por cima da cor principal, a não ser que ela seja clara demais (amarelo, bege).
    vars['--on-brand'] = HEX.test(brand) && luminance(brand) > 0.475 ? '#1f2328' : '#ffffff'
  }

  if (background && HEX.test(background)) {
    vars['--page'] = background
    if (luminance(background) < 0.215) {
      vars['--surface'] = `color-mix(in srgb, ${background} 90%, white)`
      vars['--ink'] = '#f4f5f7'
      vars['--ink-soft'] = 'rgba(255, 255, 255, 0.76)'
      vars['--muted'] = 'rgba(255, 255, 255, 0.56)'
      vars['--border'] = 'rgba(255, 255, 255, 0.14)'
      vars['--green'] = '#5ccb8b'
      vars['--red'] = '#ff8f8f'
      vars['--amber'] = '#f0b75a'
      vars['color-scheme'] = 'dark'
    }
  }

  return vars
}
