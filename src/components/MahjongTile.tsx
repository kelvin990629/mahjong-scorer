import React from 'react';
import type { TileId } from '../engine/types';
import { TILE_LABELS, parseTile } from '../engine/tiles';

export interface MahjongTileProps {
  tile: TileId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  winning?: boolean;
  uncertain?: boolean;
  concealedBack?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MahjongTileProps['size']>, string> = {
  xs: 'w-7 h-10',
  sm: 'w-9 h-[50px]',
  md: 'w-11 h-[62px]',
  lg: 'w-14 h-[78px]',
};

const ZH_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WIND_CHARS = ['', '東', '南', '西', '北'];
const FLOWER_CHARS = ['', '春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];
const SEAT_HINT = ['北', '東', '南', '西']; // rank % 4 -> 1:東, 2:南, 3:西, 0:北

const RED = '#C81E1E';
const GREEN = '#15803D';
const BLUE = '#1E3A8A';
const INK = '#111827';

function PinCircle({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r * 0.62} fill="none" stroke="#FCF7EA" strokeWidth={Math.max(1.1, r * 0.2)} />
      <circle cx={cx} cy={cy} r={r * 0.25} fill="#FCF7EA" />
    </g>
  );
}

function BambooStick({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  const w = 5.4;
  return (
    <g>
      <rect x={x - w / 2} y={y} width={w} height={h} rx={2.5} fill={color} />
      <rect x={x - w * 0.72} y={y + 0.5} width={w * 1.44} height={2} rx={1} fill={color} />
      <rect x={x - w * 0.72} y={y + h / 2 - 1} width={w * 1.44} height={2} rx={1} fill={color} />
      <rect x={x - w * 0.72} y={y + h - 2.5} width={w * 1.44} height={2} rx={1} fill={color} />
      <line x1={x} y1={y + 2} x2={x} y2={y + h - 2} stroke="#FCF7EA" strokeWidth={0.9} strokeOpacity={0.75} />
    </g>
  );
}

function renderPinSuit(rank: number) {
  switch (rank) {
    case 1:
      return (
        <g>
          <circle cx={32} cy={41} r={21} fill={GREEN} />
          <circle cx={32} cy={41} r={17} fill="#FCF7EA" />
          <circle cx={32} cy={41} r={14} fill={BLUE} />
          <circle cx={32} cy={41} r={9.5} fill="#FCF7EA" />
          <circle cx={32} cy={41} r={7.5} fill={RED} />
          <circle cx={32} cy={41} r={3.2} fill="#FCF7EA" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={32 + Math.cos(rad) * 11.7}
                cy={41 + Math.sin(rad) * 11.7}
                r={1.6}
                fill="#FCF7EA"
              />
            );
          })}
        </g>
      );
    case 2:
      return (
        <g>
          <PinCircle cx={32} cy={25} r={10.5} color={GREEN} />
          <PinCircle cx={32} cy={57} r={10.5} color={BLUE} />
        </g>
      );
    case 3:
      return (
        <g>
          <PinCircle cx={17} cy={20} r={8.2} color={BLUE} />
          <PinCircle cx={32} cy={41} r={8.2} color={RED} />
          <PinCircle cx={47} cy={62} r={8.2} color={GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <PinCircle cx={20} cy={25} r={8.8} color={BLUE} />
          <PinCircle cx={44} cy={25} r={8.8} color={GREEN} />
          <PinCircle cx={20} cy={57} r={8.8} color={GREEN} />
          <PinCircle cx={44} cy={57} r={8.8} color={BLUE} />
        </g>
      );
    case 5:
      return (
        <g>
          <PinCircle cx={18} cy={21} r={7.6} color={BLUE} />
          <PinCircle cx={46} cy={21} r={7.6} color={GREEN} />
          <PinCircle cx={32} cy={41} r={7.8} color={RED} />
          <PinCircle cx={18} cy={61} r={7.6} color={GREEN} />
          <PinCircle cx={46} cy={61} r={7.6} color={BLUE} />
        </g>
      );
    case 6:
      return (
        <g>
          <PinCircle cx={21} cy={19} r={7.3} color={GREEN} />
          <PinCircle cx={43} cy={19} r={7.3} color={GREEN} />
          <PinCircle cx={21} cy={43} r={7.3} color={RED} />
          <PinCircle cx={43} cy={43} r={7.3} color={RED} />
          <PinCircle cx={21} cy={61} r={7.3} color={RED} />
          <PinCircle cx={43} cy={61} r={7.3} color={RED} />
        </g>
      );
    case 7:
      return (
        <g>
          <PinCircle cx={17} cy={16} r={6.3} color={GREEN} />
          <PinCircle cx={32} cy={22} r={6.3} color={GREEN} />
          <PinCircle cx={47} cy={28} r={6.3} color={GREEN} />
          <PinCircle cx={21} cy={46} r={6.8} color={RED} />
          <PinCircle cx={43} cy={46} r={6.8} color={RED} />
          <PinCircle cx={21} cy={63} r={6.8} color={RED} />
          <PinCircle cx={43} cy={63} r={6.8} color={RED} />
        </g>
      );
    case 8:
      return (
        <g>
          {[16, 33, 50, 66].map((cy) => (
            <React.Fragment key={cy}>
              <PinCircle cx={21} cy={cy} r={6.6} color={BLUE} />
              <PinCircle cx={43} cy={cy} r={6.6} color={BLUE} />
            </React.Fragment>
          ))}
        </g>
      );
    case 9:
      return (
        <g>
          {[
            { y: 18, color: GREEN },
            { y: 41, color: RED },
            { y: 64, color: BLUE },
          ].map(({ y, color }) =>
            [16, 32, 48].map((x) => (
              <PinCircle key={`${x}-${y}`} cx={x} cy={y} r={6.2} color={color} />
            ))
          )}
        </g>
      );
    default:
      return null;
  }
}

function renderSouSuit(rank: number) {
  switch (rank) {
    case 1:
      return (
        <g>
          {/* Stylized Sparrow / Peacock for 1 Sou */}
          <path
            d="M17 59 C22 44, 24 30, 34 22 C39 18, 45 20, 44 26 C43 30, 38 31, 41 37 C46 42, 49 51, 40 57 C34 61, 25 63, 17 59 Z"
            fill={GREEN}
          />
          <path d="M35 20 C39 14, 44 14, 47 17 C43 19, 41 21, 38 22 Z" fill={RED} />
          <path d="M44 24 L51 25 L44 28 Z" fill="#D97706" />
          <circle cx={40} cy={24} r={1.6} fill="#FCF7EA" />
          <path d="M25 45 C31 41, 37 44, 38 51 C33 53, 27 52, 25 45 Z" fill={RED} opacity={0.85} />
          <path d="M14 63 L27 57 L20 67 Z" fill={BLUE} />
          <path d="M27 60 L27 70 M34 59 L35 70" stroke={RED} strokeWidth={2} strokeLinecap="round" />
        </g>
      );
    case 2:
      return (
        <g>
          <BambooStick x={32} y={13} h={24} color={GREEN} />
          <BambooStick x={32} y={44} h={24} color={GREEN} />
        </g>
      );
    case 3:
      return (
        <g>
          <BambooStick x={32} y={13} h={24} color={GREEN} />
          <BambooStick x={20} y={44} h={24} color={GREEN} />
          <BambooStick x={44} y={44} h={24} color={GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <BambooStick x={21} y={13} h={24} color={GREEN} />
          <BambooStick x={43} y={13} h={24} color={GREEN} />
          <BambooStick x={21} y={44} h={24} color={GREEN} />
          <BambooStick x={43} y={44} h={24} color={GREEN} />
        </g>
      );
    case 5:
      return (
        <g>
          <BambooStick x={17} y={13} h={24} color={GREEN} />
          <BambooStick x={47} y={13} h={24} color={BLUE} />
          <BambooStick x={32} y={29} h={24} color={RED} />
          <BambooStick x={17} y={44} h={24} color={BLUE} />
          <BambooStick x={47} y={44} h={24} color={GREEN} />
        </g>
      );
    case 6:
      return (
        <g>
          {[18, 32, 46].map((x) => (
            <React.Fragment key={x}>
              <BambooStick x={x} y={13} h={24} color={GREEN} />
              <BambooStick x={x} y={44} h={24} color={GREEN} />
            </React.Fragment>
          ))}
        </g>
      );
    case 7:
      return (
        <g>
          <BambooStick x={32} y={9} h={17} color={RED} />
          {[17, 32, 47].map((x) => (
            <React.Fragment key={x}>
              <BambooStick x={x} y={30} h={17} color={GREEN} />
              <BambooStick x={x} y={52} h={17} color={GREEN} />
            </React.Fragment>
          ))}
        </g>
      );
    case 8:
      return (
        <g>
          <BambooStick x={16} y={12} h={22} color={GREEN} />
          <BambooStick x={48} y={12} h={22} color={GREEN} />
          <line x1={19} y1={18} x2={32} y2={33} stroke={GREEN} strokeWidth={4.2} strokeLinecap="round" />
          <line x1={45} y1={18} x2={32} y2={33} stroke={GREEN} strokeWidth={4.2} strokeLinecap="round" />
          <BambooStick x={16} y={47} h={22} color={GREEN} />
          <BambooStick x={48} y={47} h={22} color={GREEN} />
          <line x1={19} y1={63} x2={32} y2={48} stroke={GREEN} strokeWidth={4.2} strokeLinecap="round" />
          <line x1={45} y1={63} x2={32} y2={48} stroke={GREEN} strokeWidth={4.2} strokeLinecap="round" />
        </g>
      );
    case 9:
      return (
        <g>
          {[
            { x: 17, color: GREEN },
            { x: 32, color: RED },
            { x: 47, color: BLUE },
          ].map(({ x, color }) =>
            [9, 31, 53].map((y) => <BambooStick key={`${x}-${y}`} x={x} y={y} h={17} color={color} />)
          )}
        </g>
      );
    default:
      return null;
  }
}

function renderFace(tile: TileId) {
  const { suit, rank } = parseTile(tile);

  if (suit === 'm') {
    return (
      <g textAnchor="middle">
        <text
          x={32}
          y={34}
          fill={INK}
          fontSize={25}
          fontWeight={800}
          fontFamily="'Noto Sans TC', 'PingFang TC', serif"
        >
          {ZH_NUM[rank]}
        </text>
        <text
          x={32}
          y={67}
          fill={RED}
          fontSize={26}
          fontWeight={900}
          fontFamily="'Noto Sans TC', 'PingFang TC', serif"
        >
          萬
        </text>
      </g>
    );
  }

  if (suit === 'p') return renderPinSuit(rank);
  if (suit === 's') return renderSouSuit(rank);

  if (suit === 'z') {
    if (rank <= 4) {
      return (
        <text
          x={32}
          y={54}
          textAnchor="middle"
          fill={INK}
          fontSize={36}
          fontWeight={900}
          fontFamily="'Noto Sans TC', 'PingFang TC', serif"
        >
          {WIND_CHARS[rank]}
        </text>
      );
    }
    if (rank === 5) {
      return (
        <text
          x={32}
          y={55}
          textAnchor="middle"
          fill={RED}
          fontSize={38}
          fontWeight={900}
          fontFamily="'Noto Sans TC', 'PingFang TC', serif"
        >
          中
        </text>
      );
    }
    if (rank === 6) {
      return (
        <text
          x={32}
          y={55}
          textAnchor="middle"
          fill={GREEN}
          fontSize={36}
          fontWeight={900}
          fontFamily="'Noto Sans TC', 'PingFang TC', serif"
        >
          發
        </text>
      );
    }
    // 7z: White Dragon (白板) traditional blue hollow border
    return (
      <g>
        <rect x={14} y={14} width={36} height={54} rx={4} fill="none" stroke={BLUE} strokeWidth={4} />
        <rect x={19} y={19} width={26} height={44} rx={2} fill="none" stroke={BLUE} strokeWidth={1.6} />
      </g>
    );
  }

  // Flowers f1..f8
  const seatNum = ((rank - 1) % 4) + 1;
  const isSeason = rank <= 4;
  const color = isSeason ? RED : BLUE;
  return (
    <g>
      <text x={11} y={20} fill={color} fontSize={13} fontWeight={800} fontFamily="'JetBrains Mono', monospace">
        {seatNum}
      </text>
      <text x={53} y={20} textAnchor="end" fill="#6B7280" fontSize={10} fontWeight={700}>
        {SEAT_HINT[seatNum % 4]}
      </text>
      <text
        x={32}
        y={56}
        textAnchor="middle"
        fill={color}
        fontSize={30}
        fontWeight={900}
        fontFamily="'Noto Sans TC', 'PingFang TC', serif"
      >
        {FLOWER_CHARS[rank]}
      </text>
      {/* Subtle blossom / leaf ornament */}
      <circle cx={48} cy={66} r={3.5} fill={color} opacity={0.25} />
      <circle cx={16} cy={66} r={2.4} fill={GREEN} opacity={0.35} />
    </g>
  );
}

export const MahjongTile: React.FC<MahjongTileProps> = ({
  tile,
  size = 'md',
  selected = false,
  winning = false,
  uncertain = false,
  concealedBack = false,
  disabled = false,
  onClick,
  className = '',
}) => {
  const label = TILE_LABELS[tile];
  const interactive = Boolean(onClick) && !disabled;
  const Wrapper: React.ElementType = onClick ? 'button' : 'span';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick}
      aria-label={`${label.zh} (${label.en})`}
      title={`${label.zh} · ${label.en}`}
      className={[
        'relative inline-flex items-center justify-center select-none shrink-0 transition-transform duration-100',
        SIZE_CLASSES[size],
        interactive ? 'cursor-pointer active:scale-95 hover:-translate-y-0.5' : '',
        selected ? '-translate-y-1.5 drop-shadow-[0_4px_10px_rgba(229,184,75,0.5)]' : '',
        disabled ? 'opacity-40 cursor-not-allowed' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <svg viewBox="0 0 64 88" className="w-full h-full overflow-visible" aria-hidden="true">
        {/* 3D Green Back Lip */}
        <rect x={2} y={5} width={60} height={81} rx={8} fill="#145339" />
        <rect x={2} y={3} width={60} height={80} rx={8} fill="#1C7C54" />
        {/* Front Face or Concealed Back */}
        {concealedBack ? (
          <g>
            <rect
              x={2}
              y={1}
              width={60}
              height={78}
              rx={8}
              fill="#176947"
              stroke={selected ? '#E5B84B' : '#0F4630'}
              strokeWidth={selected ? 2.5 : 1.5}
            />
            <rect
              x={9}
              y={8}
              width={46}
              height={64}
              rx={5}
              fill="none"
              stroke="#E5B84B"
              strokeOpacity={0.45}
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
          </g>
        ) : (
          <g>
            <rect
              x={2}
              y={1}
              width={60}
              height={78}
              rx={8}
              fill="#FCF7EA"
              stroke={
                winning
                  ? '#E5B84B'
                  : uncertain
                  ? '#F59E0B'
                  : selected
                  ? '#22C55E'
                  : '#D6CEBA'
              }
              strokeWidth={winning || selected || uncertain ? 2.8 : 1.3}
              strokeDasharray={uncertain ? '5 3' : undefined}
            />
            {renderFace(tile)}
          </g>
        )}
      </svg>

      {winning && (
        <span className="absolute -top-1.5 -right-1 px-1 py-0.2 rounded bg-[var(--accent-gold)] text-[#0B1F17] text-[9px] font-black leading-tight shadow">
          胡
        </span>
      )}
      {uncertain && !winning && (
        <span className="absolute -top-1.5 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-[#0B1F17] text-[9px] font-black flex items-center justify-center shadow">
          ?
        </span>
      )}
    </Wrapper>
  );
};
