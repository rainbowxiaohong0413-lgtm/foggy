import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { MistBackground } from './components/MistBackground';
import { SkyLayer } from './layer1/SkyLayer';
import { CloudRoom } from './layer2/CloudRoom';
import { OverviewSheet } from './layer3/OverviewSheet';

type View = { name: 'sky' } | { name: 'cloud'; cloudId: string };

export default function App() {
  const [view, setView] = useState<View>({ name: 'sky' });
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div className="app">
      <MistBackground />
      <AnimatePresence>
        {view.name === 'sky' ? (
          <SkyLayer
            key="sky"
            onEnterCloud={(id) => setView({ name: 'cloud', cloudId: id })}
            onOpenOverview={() => setSheetOpen(true)}
          />
        ) : (
          <CloudRoom
            key={`cloud-${view.cloudId}`}
            cloudId={view.cloudId}
            onBack={() => setView({ name: 'sky' })}
            onOpenOverview={() => {
              setView({ name: 'sky' });
              setSheetOpen(true);
            }}
          />
        )}
      </AnimatePresence>
      <OverviewSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onEnterCloud={(id) => setView({ name: 'cloud', cloudId: id })}
      />
    </div>
  );
}
