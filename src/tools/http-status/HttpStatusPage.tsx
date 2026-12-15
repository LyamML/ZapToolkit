import { useEffect, useState } from 'react';

import { usePathname } from '../../app/router/router';
import { HTTP_STATUSES } from '../../engines/http-status/httpStatuses';
import { codeOfPath } from './aliases';
import { HttpStatusReference } from './HttpStatusReference';
import { HttpStatusSession } from './HttpStatusSession';

/** Wires the reference to the clipboard and to the address, which names the open code. */
export default function HttpStatusPage(): React.JSX.Element {
  const pathname = usePathname();
  const code = codeOfPath(pathname);
  const [session] = useState(() => new HttpStatusSession(HTTP_STATUSES, code));
  // Back and Forward, and links to a code, change the address under the page.
  useEffect(() => {
    session.select(code);
  }, [session, code]);
  return <HttpStatusReference session={session} clipboard={navigator.clipboard} />;
}
