export const RARITY_COLORS = {
  Comum: '#64748B',
  Incomum: '#00C885',
  Rara: '#3178C6',
  Epica: '#5B3DF5',
  Lendaria: '#FFC400',
};

export const RARITY_LABELS = {
  Comum: 'Comum',
  Incomum: 'Incomum',
  Rara: 'Rara',
  Epica: 'Épica',
  Lendaria: 'Lendária',
};

export const QUALITY_LABELS = {
  Aceitavel: 'Aceitável',
  Boa: 'Boa',
  MuitoBoa: 'Muito Boa',
  Excelente: 'Excelente',
  Perfeita: 'Perfeita',
};

export const CATEGORY_LABELS = {
  Criatura: 'Criatura',
  Arma: 'Item / Equipável',
  Item: 'Item / Consumível',
  Utilitario: 'Utilitário / Magia',
  Terreno: 'Terreno Global',
  Comandante: 'Comandante',
};

export const KEYWORDS = [
  'Rapidez',
  'Investida',
  'Drenar',
  'Roubar Vida',
  'Regenerar',
  'Voar',
  'Furtivo',
  'Alcance',
  'Atirar',
  'Death Touch',
];

const KEYWORD_CANONICAL_MAP = new Map(KEYWORDS.map((kw) => [kw.toLowerCase(), kw]));

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const KEYWORD_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(${[...KEYWORDS]
    .sort((a, b) => b.length - a.length)
    .map((kw) => escapeRegex(kw).replace(/\s+/g, '\\s+'))
    .join('|')})(?![\\p{L}\\p{N}_])`,
  'giu'
);

export function normalizeKeywords(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const cleaned = String(item || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(KEYWORD_CANONICAL_MAP.get(key) || cleaned);
  }
  return result;
}

export function tokenizeKeywordText(text) {
  const input = String(text || '');
  if (!input) return [];
  const tokens = [];
  let lastIndex = 0;
  KEYWORD_PATTERN.lastIndex = 0;
  let match;
  while ((match = KEYWORD_PATTERN.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: input.slice(lastIndex, match.index), isKeyword: false });
    }
    tokens.push({ text: match[0], isKeyword: true });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < input.length) {
    tokens.push({ text: input.slice(lastIndex), isKeyword: false });
  }
  return tokens;
}

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'carta_custom';
}

export function buildTemplateId(card) {
  const prefix = card.tribes && card.tribes.length > 0 ? slugify(card.tribes[0]) : slugify(card.collection || 'custom');
  const base = slugify(card.name || 'sem_nome');
  return `${prefix}_${base}`;
}

export function getBackendCardTypeVariant(category) {
  if (category === 'Utilitario') return 'Item';
  return category;
}

/**
 * Converte o estado do Card Builder para o exato formato `serde_json`
 * esperado por `crate::domain::card::Card` no backend Rust do Infinity Shards.
 */
export function toBackendCard(card) {
  const mana = Math.max(0, Math.min(20, Math.round(Number(card.manaCost) || 0)));
  const atk = Math.round(Number(card.attack) || 0);
  const def = Math.round(Number(card.defense) || 0);
  const effectSlug = (card.effectId || '').trim() || slugify(card.abilityName || card.name || 'efeito_custom');

  let card_type;
  switch (card.category) {
    case 'Criatura':
      card_type = {
        Criatura: {
          base_attack: Math.max(0, atk),
          base_hp: Math.max(1, def),
          has_velocidade: Boolean(card.hasVelocidade),
        },
      };
      break;
    case 'Arma':
      card_type = {
        Arma: {
          bonus_attack: atk,
          bonus_hp: def,
        },
      };
      break;
    case 'Terreno':
      card_type = {
        Terreno: {
          global_effect_id: effectSlug,
        },
      };
      break;
    case 'Comandante':
      card_type = {
        Comandante: {
          base_hp: Math.max(100, def),
          ability_id: effectSlug,
        },
      };
      break;
    case 'Item':
    case 'Utilitario':
    default:
      card_type = {
        Item: {
          effect_id: effectSlug,
        },
      };
      break;
  }

  return {
    id: card.id || generateUuid(),
    template_id: (card.templateId || '').trim() || buildTemplateId(card),
    name: (card.name || 'Carta Sem Nome').trim(),
    mana_cost: mana,
    rarity: card.rarity || 'Comum',
    quality: card.quality || 'Boa',
    keywords: normalizeKeywords(card.keywords),
    card_type,
  };
}

/**
 * Formato completo do Builder: mantém compatibilidade direta via `backend_card`
 * e salva os campos extras (tribos, coleção, descrição, habilidade, arte).
 */
export function toBuilderExport(card) {
  return {
    schema: 'infinity-shards-card/v1',
    backend_card: toBackendCard(card),
    metadata: {
      category: card.category,
      collection: card.collection || '',
      set_code: card.setCode || '',
      tribes: Array.isArray(card.tribes) ? card.tribes : [],
      ability: {
        name: card.abilityName || '',
        trigger: card.abilityTrigger || '',
        effect_id: card.effectId || '',
      },
      description: card.description || '',
      flavor_text: card.flavorText || '',
      image: card.imageData || card.imageUrl || null,
      image_pos_y: Number(card.imagePosY ?? 50),
      image_zoom: Number(card.imageZoom ?? 100),
    },
  };
}

function escapeRust(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Gera um snippet Rust válido pronto para colar em `backend/src/application/decks.rs`.
 */
export function toRustSnippet(card) {
  const b = toBackendCard(card);
  const keywordsList =
    b.keywords.length > 0
      ? `vec![${b.keywords.map((k) => `"${escapeRust(k)}".to_string()`).join(', ')}]`
      : 'vec![]';

  let cardTypeRust;
  if ('Criatura' in b.card_type) {
    const c = b.card_type.Criatura;
    cardTypeRust = `CardType::Criatura {\n        base_attack: ${c.base_attack},\n        base_hp: ${c.base_hp},\n        has_velocidade: ${c.has_velocidade},\n    }`;
  } else if ('Arma' in b.card_type) {
    const a = b.card_type.Arma;
    cardTypeRust = `CardType::Arma {\n        bonus_attack: ${a.bonus_attack},\n        bonus_hp: ${a.bonus_hp},\n    }`;
  } else if ('Terreno' in b.card_type) {
    const t = b.card_type.Terreno;
    cardTypeRust = `CardType::Terreno {\n        global_effect_id: "${escapeRust(t.global_effect_id)}".to_string(),\n    }`;
  } else if ('Comandante' in b.card_type) {
    const cmd = b.card_type.Comandante;
    cardTypeRust = `CardType::Comandante {\n        base_hp: ${cmd.base_hp},\n        ability_id: "${escapeRust(cmd.ability_id)}".to_string(),\n    }`;
  } else {
    const it = b.card_type.Item;
    cardTypeRust = `CardType::Item {\n        effect_id: "${escapeRust(it.effect_id)}".to_string(),\n    }`;
  }

  const tribesComment = card.tribes?.length ? card.tribes.join(', ') : 'Sem tribo';
  const keywordsComment = b.keywords.length ? ` | Palavras-chave: ${b.keywords.join(', ')}` : '';
  const descComment = (card.description || '').replace(/\n/g, ' ');

  return `// Coleção: ${card.collection || 'Base Set'} (${card.setCode || 'N/A'}) | Tribos: ${tribesComment}${keywordsComment}
// ${descComment || 'Sem descrição'}
Card {
    id: Uuid::new_v4(),
    template_id: "${escapeRust(b.template_id)}".to_string(),
    name: "${escapeRust(b.name)}".to_string(),
    mana_cost: ${b.mana_cost},
    rarity: Rarity::${b.rarity},
    quality: Quality::${b.quality},
    keywords: ${keywordsList},
    card_type: ${cardTypeRust},
}`;
}

export function toBatchRustModule(cards, setName = 'custom_set') {
  const fnName = `build_${slugify(setName)}_cards`;
  const entries = cards
    .map((c) =>
      toRustSnippet(c)
        .split('\n')
        .map((line) => `        ${line}`)
        .join('\n')
    )
    .join(',\n\n');

  return `use uuid::Uuid;
use crate::domain::card::{Card, CardType, Quality, Rarity};

pub fn ${fnName}() -> Vec<Card> {
    vec![
${entries}
    ]
}
`;
}

/**
 * Importa tanto um JSON Completo do Builder quanto um JSON puro do backend Rust.
 */
export function normalizeImportedCard(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (raw.schema === 'infinity-shards-card/v1' && raw.backend_card) {
    const b = raw.backend_card;
    const m = raw.metadata || {};
    const parsed = parseBackendCardType(b.card_type, m.category);
    return {
      id: b.id || generateUuid(),
      templateId: b.template_id || '',
      name: b.name || 'Carta Importada',
      manaCost: Number(b.mana_cost ?? 0),
      rarity: b.rarity || 'Comum',
      quality: b.quality || 'Boa',
      keywords: normalizeKeywords(b.keywords || m.keywords),
      category: parsed.category,
      attack: parsed.attack,
      defense: parsed.defense,
      hasVelocidade: parsed.hasVelocidade,
      effectId: m.ability?.effect_id || parsed.effectId,
      abilityName: m.ability?.name || '',
      abilityTrigger: m.ability?.trigger || '',
      description: m.description || '',
      flavorText: m.flavor_text || '',
      collection: m.collection || 'Base Set',
      setCode: m.set_code || 'SET-001',
      tribes: Array.isArray(m.tribes) ? m.tribes : [],
      imageData: typeof m.image === 'string' && m.image.startsWith('data:') ? m.image : '',
      imageUrl: typeof m.image === 'string' && !m.image.startsWith('data:') ? m.image : '',
      imagePosY: Number(m.image_pos_y ?? 50),
      imageZoom: Number(m.image_zoom ?? 100),
    };
  }

  if (raw.card_type && raw.name) {
    const parsed = parseBackendCardType(raw.card_type);
    return {
      id: raw.id || generateUuid(),
      templateId: raw.template_id || '',
      name: raw.name,
      manaCost: Number(raw.mana_cost ?? 0),
      rarity: raw.rarity || 'Comum',
      quality: raw.quality || 'Boa',
      keywords: normalizeKeywords(raw.keywords),
      category: parsed.category,
      attack: parsed.attack,
      defense: parsed.defense,
      hasVelocidade: parsed.hasVelocidade,
      effectId: parsed.effectId,
      abilityName: '',
      abilityTrigger: '',
      description: '',
      flavorText: '',
      collection: 'Importado',
      setCode: 'IMP-001',
      tribes: [],
      imageData: '',
      imageUrl: '',
      imagePosY: 50,
      imageZoom: 100,
    };
  }

  return null;
}

function parseBackendCardType(cardType, preferredCategory) {
  if (cardType.Criatura) {
    return {
      category: 'Criatura',
      attack: Number(cardType.Criatura.base_attack ?? 100),
      defense: Number(cardType.Criatura.base_hp ?? 200),
      hasVelocidade: Boolean(cardType.Criatura.has_velocidade),
      effectId: '',
    };
  }
  if (cardType.Arma) {
    return {
      category: 'Arma',
      attack: Number(cardType.Arma.bonus_attack ?? 50),
      defense: Number(cardType.Arma.bonus_hp ?? 50),
      hasVelocidade: false,
      effectId: '',
    };
  }
  if (cardType.Terreno) {
    return {
      category: 'Terreno',
      attack: 0,
      defense: 0,
      hasVelocidade: false,
      effectId: cardType.Terreno.global_effect_id || '',
    };
  }
  if (cardType.Comandante) {
    return {
      category: 'Comandante',
      attack: 0,
      defense: Number(cardType.Comandante.base_hp ?? 1000),
      hasVelocidade: false,
      effectId: cardType.Comandante.ability_id || '',
    };
  }
  return {
    category: preferredCategory === 'Utilitario' ? 'Utilitario' : 'Item',
    attack: 0,
    defense: 0,
    hasVelocidade: false,
    effectId: cardType.Item?.effect_id || '',
  };
}
