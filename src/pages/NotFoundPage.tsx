import { Compass } from 'lucide-react';
import { MessagePanel } from '../components/ui/MessagePanel';
import { APP_NAME } from '../config/app';

export function NotFoundPage() {
  return (
    <>
      <title>{`Page not found · ${APP_NAME}`}</title>
      <MessagePanel icon={Compass} title="Page not found">
        The page you requested does not exist in {APP_NAME}.
      </MessagePanel>
    </>
  );
}
