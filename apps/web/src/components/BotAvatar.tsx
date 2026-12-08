import { useI18n } from '@/i18n';
import { Hash, Shuffle } from 'lucide-react';
import { useId, useMemo, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { useAgentActivity } from '@/lib/agent-activity';

const presets = [
  'avatars.greenCapsule', 'avatars.orangeSquare', 'avatars.redTriangle', 'avatars.bluePebble',
  'avatars.violetCloud', 'avatars.pinkSquircle', 'avatars.tealHexagon', 'avatars.amberPentagon',
  'avatars.violetCircle', 'avatars.blueDiamond', 'avatars.tealGhost', 'avatars.pinkOctopus',
] as const;

const layouts = [
  [],
  [[2, 2, 48]],
  [[4, 4, 33], [15, 15, 33]],
  [[12, 0, 28], [0, 26, 26], [26, 26, 26]],
  [[0, 0, 26], [26, 0, 26], [0, 26, 26], [26, 26, 26]],
  [[0, 6, 17], [17, 6, 17], [34, 6, 17], [9, 27, 17], [26, 27, 17]],
  [[0, 6, 17], [17, 6, 17], [34, 6, 17], [0, 27, 17], [17, 27, 17], [34, 27, 17]],
];

const sourceAvatars = import.meta.glob('../assets/bot-avatars/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const artwork = presets.map((_, index) => {
  const svg = sourceAvatars[`../assets/bot-avatars/${index + 1}.svg`];
  return {
    viewBox: /viewBox="([^"]+)"/.exec(svg)![1],
    body: /<path d="([^"]+)" fill="#fff"/.exec(svg)![1],
    color: /<rect [^>]*fill="([^"]+)"/.exec(svg)![1],
    shapeTransform: /class="bot-motion"><g transform="([^"]+)"/.exec(svg)![1],
    eyes: [...svg.matchAll(/<g transform="([^"]+)"><path class="bot-eye" d="([^"]+)"/g)]
      .map(([, transform, path]) => ({ transform, path })),
  };
});

// IDs 1–12 keep their original preset colors. Higher IDs encode a shape/color pair.
function avatarAppearance(id: number) {
  const count = artwork.length;
  if (Number.isInteger(id) && id > count && id <= count + count * count) {
    const combination = id - count - 1;
    return { shape: Math.floor(combination / count), color: combination % count };
  }
  const preset = artwork[id - 1] ? id - 1 : 0;
  return { shape: preset, color: preset };
}

export function BotAvatar({ id, botId, className, label }: {
  id: number;
  botId?: string | null;
  className?: string;
  label?: string;
}) {
  const appearance = avatarAppearance(id);
  const { viewBox, body, shapeTransform, eyes } = artwork[appearance.shape];
  const { color } = artwork[appearance.color];
  const maskId = `avatar-mask-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const activity = useAgentActivity(botId);
  const phase = activity?.phase ?? 'focused';
  const since = activity?.since;
  const delay = useMemo(() => {
    // Newly mounted copies join the same animation cycle as existing copies.
    const elapsed = since === undefined
      ? (Date.now() + (appearance.shape + 1) * 290) % 102600
      : Math.max(0, Date.now() - since);
    return `-${elapsed}ms`;
  }, [since, phase, appearance.shape]);
  return (
    <svg
      className={className ? `bot-avatar ${className}` : 'bot-avatar'}
      data-expression={phase}
      viewBox={viewBox}
      style={{ '--avatar-phase-delay': delay } as CSSProperties}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={-158} y={-158} width={316} height={316}>
          <path d={body} fill="#fff" />
          <g className="bot-avatar-gaze">
            {eyes.map(({ transform, path }) => (
              <g key={transform} transform={transform}>
                <path d={path} className="bot-avatar-eye" fill="#000" />
              </g>
            ))}
          </g>
        </mask>
      </defs>
      <g transform={shapeTransform}>
        <path d={body} fill="#17181d" />
        <rect x={-158} y={-158} width={316} height={316} fill={color} mask={`url(#${maskId})`} />
      </g>
    </svg>
  );
}

export function ChannelAvatar({ avatarIds, avatarBotIds }: { avatarIds: number[]; avatarBotIds?: string[] }) {
  const visible = avatarIds.slice(0, 6);
  return (
    <span className="channel-avatar" aria-hidden="true" data-count={visible.length}>
      {visible.length === 0 && <Hash size={16} />}
      {visible.map((avatarId, index) => {
        const [x, y, size] = layouts[visible.length][index];
        return (
          <span key={avatarBotIds?.[index] ?? index} className="channel-avatar-piece"
            style={{ left: `${x / 52 * 100}%`, top: `${y / 52 * 100}%`, width: `${size / 52 * 100}%` }}>
            <BotAvatar id={avatarId} botId={avatarBotIds?.[index]} />
          </span>
        );
      })}
    </span>
  );
}

export function BotAvatarPicker({ value, onSelect, disabled, allowRandom = false }: {
  value: number;
  onSelect: (avatarId: number) => void;
  disabled?: boolean;
  allowRandom?: boolean;
}) {
  const { t } = useI18n();
  const choices = allowRandom ? presets.slice(0, -1) : presets;

  function chooseRandom() {
    const count = artwork.length;
    const previous = avatarAppearance(value);
    let shape: number;
    let color: number;
    do {
      shape = Math.floor(Math.random() * count);
      color = Math.floor(Math.random() * count);
    } while (shape === previous.shape && color === previous.color);
    onSelect(count + shape * count + color + 1);
  }

  return (
    <div className={allowRandom ? 'avatar-picker avatar-picker-grid' : 'avatar-picker'} role="group" aria-label={t('avatars.presets')}>
      {choices.map((name, index) => (
        <Button key={name} type="button" size="icon-lg" variant="outline" disabled={disabled}
          aria-label={t(name)} aria-pressed={value === index + 1} title={t(name)} onClick={() => onSelect(index + 1)}>
          <BotAvatar id={index + 1} />
        </Button>
      ))}
      {allowRandom && (
        <Button type="button" size="icon-lg" variant="outline" disabled={disabled}
          aria-label={t('avatars.random')} aria-pressed={value > presets.length} title={t('avatars.random')} onClick={chooseRandom}>
          <Shuffle />
        </Button>
      )}
    </div>
  );
}
