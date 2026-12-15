import { MatchSetupScreen } from './components/MatchSetupScreen';
import { SquadBuilderScreen } from './components/SquadBuilderScreen';
import { DraftScreen } from './components/DraftScreen';
import { MatchScreenOpcaoC } from './match/MatchScreenOpcaoC';
import { useGameStore } from './store/gameStore';

export function App() {
  const screen = useGameStore((s) => s.screen);

  if (screen === 'setup') {
    return <MatchSetupScreen />;
  }
  if (screen === 'builder') {
    return <SquadBuilderScreen />;
  }
  if (screen === 'draft') {
    return <DraftScreen />;
  }
  return <MatchScreenOpcaoC />;
}
