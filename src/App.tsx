import HandTracker from './components/HandTracker';

export default function App() {
  return (
    <main style={{ padding: 24 }}>
      <h1 style={{ fontSize: '1.8rem', lineHeight: 1.3 }}>Wirtualny instrument sterowany gestami dłoni</h1>
      <HandTracker onLandmarks={(l) => l && console.debug('landmarks:', l.length)} />
    </main>
  );
}
