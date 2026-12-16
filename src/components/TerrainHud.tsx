import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Crown,
  Flame,
  Heart,
  Moon,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Wind,
} from 'lucide-react';
import {
  KAEL_ANIM_MAP,
  KAEL_SKILLS,
  KaelAnimId,
  KaelCooldowns,
  KaelSkillSlotId,
  KaelSkillSpec,
  KaelWeaponState,
} from '../kael/kaelConfig';
import { KAEL_WEAPONS, KaelWeaponId } from '../kael/weaponCatalog';
import { MapStats } from '../terrain/buildAnimeMapScene';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
} from '../terrain/lightingPresets';

interface TerrainHudProps {
  stats: MapStats;
  lighting: LightingPresetId;
  cameraPreset: CameraPresetId;
  activeAnim: KaelAnimId;
  activeSkill: KaelSkillSlotId | null;
  comboStage: 0 | 1 | 2;
  weaponId: KaelWeaponId;
  weaponState: KaelWeaponState;
  cooldowns: KaelCooldowns;
  kaelReady: boolean;
  kaelError: boolean;
  playerHealth: number;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onRegenerate: () => void;
  onSelectLighting: (id: LightingPresetId) => void;
  onSelectCamera: (id: CameraPresetId) => void;
  onTriggerSkill: (id: KaelSkillSlotId) => void;
  onToggleSheathe: () => void;
  onSelectWeapon: (id: KaelWeaponId) => void;
  onResetIdle: () => void;
}

const LIGHTING_ORDER: LightingPresetId[] = ['morning', 'noon', 'sunset', 'night'];
const CAMERA_ORDER: CameraPresetId[] = ['overview', 'center', 'hills'];

const ACCENT_STYLES: Record<
  KaelSkillSpec['accent'],
  {
    activeCard: string;
    iconBg: string;
    barFill: string;
    pipActive: string;
  }
> = {
  emerald: {
    activeCard: 'border-emerald-400 bg-emerald-500/20 text-white shadow-sm',
    iconBg: 'text-emerald-300',
    barFill: 'bg-emerald-400/35',
    pipActive: 'bg-emerald-400',
  },
  sky: {
    activeCard: 'border-sky-400 bg-sky-500/20 text-white shadow-sm',
    iconBg: 'text-sky-300',
    barFill: 'bg-sky-400/35',
    pipActive: 'bg-sky-400',
  },
  teal: {
    activeCard: 'border-teal-400 bg-teal-500/20 text-white shadow-sm',
    iconBg: 'text-teal-300',
    barFill: 'bg-teal-400/35',
    pipActive: 'bg-teal-400',
  },
  amber: {
    activeCard: 'border-amber-400 bg-amber-500/20 text-white shadow-sm',
    iconBg: 'text-amber-300',
    barFill: 'bg-amber-400/35',
    pipActive: 'bg-amber-400',
  },
  rose: {
    activeCard: 'border-rose-400 bg-rose-500/20 text-white shadow-sm',
    iconBg: 'text-rose-300',
    barFill: 'bg-rose-400/35',
    pipActive: 'bg-rose-400',
  },
  violet: {
    activeCard: 'border-violet-400 bg-violet-500/20 text-white shadow-sm',
    iconBg: 'text-violet-300',
    barFill: 'bg-violet-400/35',
    pipActive: 'bg-violet-400',
  },
};

function SkillIcon({ id, className }: { id: KaelSkillSlotId; className: string }) {
  switch (id) {
    case 'basicCombo':
      return <Swords className={className} aria-hidden="true" />;
    case 'dash':
      return <Wind className={className} aria-hidden="true" />;
    case 'attack':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'regularCombo':
      return <Flame className={className} aria-hidden="true" />;
    case 'heavyCombo':
      return <Crown className={className} aria-hidden="true" />;
    case 'feralSlash':
      return <Sparkles className={className} aria-hidden="true" />;
  }
}

export function TerrainHud({
  stats,
  lighting,
  cameraPreset,
  activeAnim,
  activeSkill,
  comboStage,
  weaponId,
  weaponState,
  cooldowns,
  kaelReady,
  kaelError,
  playerHealth,
  dockCollapsed,
  onToggleDock,
  onRegenerate,
  onSelectLighting,
  onSelectCamera,
  onTriggerSkill,
  onToggleSheathe,
  onSelectWeapon,
  onResetIdle,
}: TerrainHudProps) {
  const activeAnimLabel = KAEL_ANIM_MAP[activeAnim]?.label ?? 'Guarda';
  const isSheathed = weaponState === 'sheathed' || weaponState === 'sheathing';
  const LightingIcon = lighting === 'night' ? Moon : Sun;
  const healthPercent = Math.max(0, Math.min(100, playerHealth));

  return (
    <>
      {!kaelReady && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center p-6">
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-xl bg-white/92 px-4 py-2.5 text-xs font-medium text-slate-700 shadow-sm ring-1 ring-slate-900/10 sm:text-sm"
          >
            {kaelError ? (
              <span className="text-rose-700">
                Não foi possível carregar o Kael. Recarregue a página (Ctrl+Shift+R).
              </span>
            ) : (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600"
                  aria-hidden="true"
                />
                <span>Carregando Kael…</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Minimal top-left title & compact control summary */}
      <header className="pointer-events-none fixed top-3 left-3 z-10 max-w-[calc(100vw-1.5rem)] sm:top-5 sm:left-6">
        <div className="pointer-events-auto inline-block rounded-xl bg-white/94 px-3 py-2 shadow-sm ring-1 ring-slate-900/10 sm:px-4 sm:py-2.5">
          <h1 className="font-display text-sm font-semibold tracking-tight text-slate-900 sm:text-lg">
            Vale Celadon
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-600 tabular-nums sm:text-xs">
            <span>Mapa #{stats.seed}</span>
            <span aria-hidden="true">·</span>
            <span>{stats.monsters} monstros</span>
            <span aria-hidden="true">·</span>
            <span>
              {kaelReady
                ? 'WASD Andar · Shift Correr · Espaço Pular · Clique Atacar · Q Bainha · 1–5 Skills'
                : 'Carregando Kael…'}
            </span>
          </p>
          <div className="mt-2 flex items-center gap-2" aria-label={`Vida do Kael: ${healthPercent}%`}>
            <Heart className={`h-3.5 w-3.5 shrink-0 ${healthPercent < 30 ? 'fill-rose-500 text-rose-600' : 'fill-rose-400 text-rose-500'}`} aria-hidden="true" />
            <div
              className="h-2 w-32 overflow-hidden rounded-full bg-slate-200 ring-1 ring-slate-900/10"
              role="progressbar"
              aria-label="Vida do Kael"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={healthPercent}
            >
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${healthPercent < 30 ? 'bg-rose-600' : 'bg-gradient-to-r from-rose-500 to-emerald-400'}`}
                style={{ width: `${healthPercent}%` }}
              />
            </div>
            <span className="min-w-7 text-[10px] font-semibold tabular-nums text-slate-600">{healthPercent}</span>
          </div>
        </div>
      </header>

      {/* Collapsible Bottom HUD (Combat Skills Hotbar + Scene Controls) */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-10 flex w-max max-w-[95vw] -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={!dockCollapsed}
          aria-controls="terrain-control-dock"
          className="pointer-events-auto inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/94 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm ring-1 ring-slate-900/10 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0 sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-xs"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mostrar HUD</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ocultar HUD</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            id="terrain-control-dock"
            className="pointer-events-auto flex max-w-[95vw] flex-col items-center gap-1.5 sm:gap-2"
          >
            {/* Skills Action HUD */}
            <section
              aria-label="Habilidades do Kael"
              className="w-full rounded-2xl bg-slate-900/95 p-2 text-slate-100 shadow-xl ring-1 ring-white/15 sm:px-3 sm:py-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300 sm:text-xs">
                  <span className="font-semibold tracking-wide text-white uppercase">
                    Skills · Kael
                  </span>
                  <span className="text-slate-500" aria-hidden="true">
                    /
                  </span>
                  <span className="text-emerald-300 tabular-nums">{activeAnimLabel}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Modular Weapon + Scabbard Switcher */}
                  <div
                    className="flex items-center gap-0.5 rounded-lg bg-slate-800/90 p-0.5 ring-1 ring-white/10"
                    role="group"
                    aria-label="Armas e bainhas"
                  >
                    {KAEL_WEAPONS.map((w) => {
                      const selected = weaponId === w.id;
                      const shortName = w.id === 'celadonKatana' ? 'Celadon' : 'Carmesim';
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={!kaelReady}
                          onClick={() => onSelectWeapon(w.id)}
                          aria-pressed={selected}
                          title={`${w.label} + ${w.scabbardLabel}`}
                          className={`min-h-6 rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-400 disabled:opacity-45 sm:text-[11px] ${
                            selected
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {shortName}
                        </button>
                      );
                    })}
                  </div>

                  {/* Sheathe / Unsheathe Weapon (Q) */}
                  <button
                    type="button"
                    disabled={!kaelReady}
                    onClick={onToggleSheathe}
                    aria-pressed={isSheathed}
                    title="Guardar ou sacar espada na bainha (Q)"
                    className={`inline-flex min-h-7 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-400 disabled:opacity-45 ${
                      isSheathed
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    <span>{isSheathed ? 'Sacar' : 'Guardar'}</span>
                    <kbd className="rounded bg-slate-950/85 px-1 py-0.2 font-sans text-[10px] font-bold text-slate-200 ring-1 ring-white/15">
                      Q
                    </kbd>
                  </button>

                  {/* Idle Reset */}
                  <button
                    type="button"
                    disabled={!kaelReady}
                    onClick={onResetIdle}
                    aria-pressed={activeAnim === 'idle' || activeAnim === 'idleUnarmed'}
                    title="Voltar para postura de guarda"
                    className={`inline-flex min-h-7 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-400 disabled:opacity-45 ${
                      activeAnim === 'idle' || activeAnim === 'idleUnarmed'
                        ? 'border-slate-500 bg-slate-800 text-white'
                        : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    <Shield className="h-3 w-3 text-slate-300" aria-hidden="true" />
                    <span>Guarda</span>
                  </button>
                </div>
              </div>

              <div
                className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2"
                role="group"
                aria-label="Barra de habilidades"
              >
                {KAEL_SKILLS.map((skill) => {
                  const cd = cooldowns[skill.id] ?? 0;
                  const onCooldown = cd > 0.05;
                  const cdRatio = onCooldown
                    ? Math.min(1, cd / Math.max(0.1, skill.cooldownSec))
                    : 0;
                  const isActive = activeSkill === skill.id;
                  const style = ACCENT_STYLES[skill.accent];
                  const isComboActive =
                    skill.id === 'basicCombo' &&
                    (activeAnim === 'comboA' ||
                      activeAnim === 'comboB' ||
                      activeAnim === 'comboC');

                  return (
                    <button
                      key={skill.id}
                      type="button"
                      disabled={!kaelReady}
                      onClick={() => onTriggerSkill(skill.id)}
                      aria-label={`${skill.label} (${skill.keybind}): ${skill.shortDesc}`}
                      aria-pressed={isActive}
                      title={`${skill.label} [${skill.keybind}] — ${skill.shortDesc}`}
                      className={`group relative flex min-h-[58px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border px-2 py-1.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:opacity-45 sm:min-h-[62px] sm:min-w-[104px] sm:px-2.5 sm:py-2 ${
                        isActive
                          ? style.activeCard
                          : 'border-slate-700/90 bg-slate-800/90 text-slate-100 hover:border-slate-500 hover:bg-slate-800'
                      }`}
                    >
                      {/* Live Cooldown Sweep Overlay */}
                      {onCooldown && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/65 transition-[height] duration-75"
                          style={{ height: `${Math.round(cdRatio * 100)}%` }}
                        />
                      )}

                      {/* Top row: Icon + Keybind / Cooldown */}
                      <div className="relative z-10 flex w-full items-center justify-between gap-1">
                        <SkillIcon
                          id={skill.id}
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-white' : style.iconBg
                          }`}
                        />
                        {onCooldown ? (
                          <span className="rounded bg-slate-950/90 px-1 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                            {cd.toFixed(1)}s
                          </span>
                        ) : (
                          <kbd className="rounded bg-slate-950/85 px-1.5 py-0.5 font-sans text-[10px] font-semibold tracking-tight text-slate-200 ring-1 ring-white/15">
                            {skill.keybind}
                          </kbd>
                        )}
                      </div>

                      {/* Bottom row: Skill Name + 3-Hit Combo Pips */}
                      <div className="relative z-10 mt-1 w-full">
                        <span className="block truncate text-[11px] leading-tight font-semibold sm:text-xs">
                          {skill.label}
                        </span>

                        {skill.id === 'basicCombo' ? (
                          <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                            {[0, 1, 2].map((step) => (
                              <span
                                key={step}
                                className={`h-1 flex-1 rounded-xs transition-colors ${
                                  isComboActive && comboStage >= step
                                    ? style.pipActive
                                    : 'bg-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                        ) : (
                          <span
                            className={`mt-1 block h-1 w-full rounded-xs ${
                              isActive ? style.pipActive : 'bg-slate-700/70'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Scene Controls: Lighting, Camera & New Map */}
            <nav
              aria-label="Controles do cenário"
              className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/94 p-1.5 shadow-lg ring-1 ring-slate-900/10 sm:flex-nowrap sm:gap-3 sm:px-3 sm:py-2"
            >
              {/* Lighting Presets */}
              <div
                className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-0.5 sm:gap-1 sm:p-1"
                role="group"
                aria-label="Iluminação"
              >
                <LightingIcon
                  className={`mx-1 hidden h-3.5 w-3.5 shrink-0 sm:block ${
                    lighting === 'night' ? 'text-indigo-400' : 'text-amber-500'
                  }`}
                  aria-hidden="true"
                />
                {LIGHTING_ORDER.map((id) => {
                  const preset = LIGHTING_PRESETS[id];
                  const active = lighting === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectLighting(id)}
                      aria-pressed={active}
                      className={`min-h-8 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 sm:px-2.5 sm:text-xs ${
                        active
                          ? id === 'night'
                            ? 'bg-slate-800 text-indigo-100 shadow-xs'
                            : 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Camera Presets */}
              <div
                className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-0.5 sm:gap-1 sm:p-1"
                role="group"
                aria-label="Câmera"
              >
                <Camera
                  className="mx-1 hidden h-3.5 w-3.5 shrink-0 text-sky-600 sm:block"
                  aria-hidden="true"
                />
                {CAMERA_ORDER.map((id) => {
                  const preset = CAMERA_PRESETS[id];
                  const active = cameraPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectCamera(id)}
                      aria-pressed={active}
                      className={`min-h-8 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 sm:px-2.5 sm:text-xs ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Regenerate Seed Button */}
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex min-h-8 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 active:bg-emerald-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Novo Mapa</span>
              </button>
            </nav>
          </div>
        )}
      </div>
    </>
  );
}
