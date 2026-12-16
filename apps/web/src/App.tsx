import { useEffect } from 'react';
import { MatchSetupScreen } from './components/MatchSetupScreen';
import { SquadBuilderScreen } from './components/SquadBuilderScreen';
import { DraftScreen } from './components/DraftScreen';
import { AdminPanelScreen } from './components/AdminPanelScreen';
import { MatchScreenOpcaoC } from './match/MatchScreenOpcaoC';
import { RealTimeMatchScreen } from './match/RealTimeMatchScreen';
import { syncCatalogFromServer } from './api/catalogClient';
import { useGameStore } from './store/gameStore';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const matchEngineMode = useGameStore((s) => s.matchEngineMode);
  const activePuzzle = useGameStore((s) => s.activePuzzle);
  const pvp = useGameStore((s) => s.pvp);
  const bumpCatalogVersion = useGameStore((s) => s.bumpCatalogVersion);

  useEffect(() => {
    void syncCatalogFromServer().then((res) => {
      if (res.synced) {
        bumpCatalogVersion();
      }
    });
  }, [bumpCatalogVersion]);

  if (screen === 'admin') {
    return <AdminPanelScreen />;
  }
  if (screen === 'setup') {
    return <MatchSetupScreen />;
  }
  if (screen === 'builder') {
    return <SquadBuilderScreen />;
  }
  if (screen === 'draft') {
    return <DraftScreen />;
  }
  if (matchEngineMode === 'realtime' && !activePuzzle && !pvp) {
    return <RealTimeMatchScreen />;
  }
  return <MatchScreenOpcaoC />;
}
