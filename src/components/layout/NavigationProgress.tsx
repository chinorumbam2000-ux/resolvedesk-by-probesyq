import { useNavigation, useRevalidator } from 'react-router';

/**
 * A thin bar at the top of the window while page data loads from the API.
 * It appears only if loading takes longer than a moment, so fast navigation
 * doesn't flicker; with reduced motion the bar is shown without animation.
 */
export function NavigationProgress() {
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  if (navigation.state === 'idle' && revalidator.state === 'idle') return null;

  return (
    <div
      role="progressbar"
      aria-label="Loading ticket data"
      data-testid="navigation-progress"
      className="rd-progress-delay pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-blue-100"
    >
      <div className="rd-progress-bar h-full w-1/3 bg-blue-600" />
    </div>
  );
}
