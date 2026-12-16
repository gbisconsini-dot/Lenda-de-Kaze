import { useCallback, useEffect, useRef, useState } from 'react';
import { TerrainHud } from './components/TerrainHud';
import {
  KaelAnimId,
  KaelCooldowns,
  KaelSkillSlotId,
  KaelWeaponState,
  createInitialCooldowns,
} from './kael/kaelConfig';
import { KaelWeaponId } from './kael/weaponCatalog';
import {
  AnimeMapController,
  MapStats,
  mountAnimeMapScene,
} from './terrain/buildAnimeMapScene';
import { CameraPresetId, LightingPresetId } from './terrain/lightingPresets';

const INITIAL_SEED = 2026;

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<AnimeMapController | null>(null);

  const [stats, setStats] = useState<MapStats>({
    seed: INITIAL_SEED,
    grassTufts: 0,
    flowers: 0,
    rocks: 0,
    monsters: 0,
  });
  const [lighting, setLighting] = useState<LightingPresetId>('morning');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [activeAnim, setActiveAnim] = useState<KaelAnimId>('idle');
  const [activeSkill, setActiveSkill] = useState<KaelSkillSlotId | null>(null);
  const [comboStage, setComboStage] = useState<0 | 1 | 2>(0);
  const [weaponId, setWeaponId] = useState<KaelWeaponId>('celadonKatana');
  const [weaponState, setWeaponState] = useState<KaelWeaponState>('drawn');
  const [cooldowns, setCooldowns] = useState<KaelCooldowns>(createInitialCooldowns);
  const [kaelReady, setKaelReady] = useState(false);
  const [kaelError, setKaelError] = useState(false);
  const [playerHealth, setPlayerHealth] = useState(100);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const result = mountAnimeMapScene(mount, INITIAL_SEED, 'morning', {
      onWebGLUnavailable: () => setWebglError(true),
      onKaelLoaded: () => setKaelReady(true),
      onKaelLoadError: () => setKaelError(true),
      onPlayerHealthChange: setPlayerHealth,
      onKaelHudChange: (hud) => {
        setActiveAnim(hud.activeAnim);
        setActiveSkill(hud.activeSkill);
        setComboStage(hud.comboStage);
        setWeaponId(hud.weaponId);
        setWeaponState(hud.weaponState);
        setCooldowns(hud.cooldowns);
      },
    });

    if (!result) return;

    controllerRef.current = result.controller;
    setStats(result.initialStats);

    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleRegenerate = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const nextSeed = stats.seed + 1;
    const nextStats = controller.regenerate(nextSeed);
    setStats(nextStats);
  }, [stats.seed]);

  const handleSelectLighting = useCallback((id: LightingPresetId) => {
    setLighting(id);
    controllerRef.current?.setLighting(id);
  }, []);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    controllerRef.current?.setCameraPreset(id);
  }, []);

  const handleTriggerSkill = useCallback((id: KaelSkillSlotId) => {
    controllerRef.current?.triggerKaelSkill(id);
  }, []);

  const handleToggleSheathe = useCallback(() => {
    controllerRef.current?.toggleKaelSheathe();
  }, []);

  const handleSelectWeapon = useCallback((id: KaelWeaponId) => {
    controllerRef.current?.setKaelWeapon(id);
  }, []);

  const handleResetIdle = useCallback(() => {
    controllerRef.current?.triggerKaelIdle();
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-sky-100"
      data-seed={stats.seed}
      data-lighting={lighting}
      data-camera={cameraPreset}
      data-kael-ready={kaelReady ? 'true' : 'false'}
      data-kael-error={kaelError ? 'true' : 'false'}
      data-kael-anim={activeAnim}
      data-kael-skill={activeSkill ?? 'none'}
      data-kael-combo={comboStage}
      data-kael-weapon={weaponId}
      data-kael-weapon-state={weaponState}
    >
      {/* Dedicated WebGL canvas mount container isolated from React HUD updates */}
      <div
        ref={canvasMountRef}
        data-testid="terrain-canvas-container"
        className="h-full w-full"
      />

      {webglError ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-sky-50 p-6">
          <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/10">
            <h1 className="font-display text-lg font-semibold text-slate-900">
              WebGL indisponível
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Não foi possível inicializar o renderizador 3D neste navegador. Ative a aceleração
              gráfica ou tente outro navegador compatível com WebGL2.
            </p>
          </div>
        </div>
      ) : (
        <TerrainHud
          stats={stats}
          lighting={lighting}
          cameraPreset={cameraPreset}
          activeAnim={activeAnim}
          activeSkill={activeSkill}
          comboStage={comboStage}
          weaponId={weaponId}
          weaponState={weaponState}
          cooldowns={cooldowns}
          kaelReady={kaelReady}
          kaelError={kaelError}
          playerHealth={playerHealth}
          dockCollapsed={dockCollapsed}
          onToggleDock={() => setDockCollapsed((prev) => !prev)}
          onRegenerate={handleRegenerate}
          onSelectLighting={handleSelectLighting}
          onSelectCamera={handleSelectCamera}
          onTriggerSkill={handleTriggerSkill}
          onToggleSheathe={handleToggleSheathe}
          onSelectWeapon={handleSelectWeapon}
          onResetIdle={handleResetIdle}
        />
      )}
    </main>
  );
}
