import { HomePortal } from '@/components/HomePortal';
import { getServerSession } from '@/lib/session';
import { buildVillageHealth, getAllResolvedVillages } from '@/villages';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [villages, session] = await Promise.all([
    getAllResolvedVillages(),
    getServerSession(),
  ]);
  const cards = villages.map((v) => buildVillageHealth(v, session));
  const sessionUser = session
    ? { email: session.email, name: session.name, picture: session.picture }
    : null;

  return <HomePortal initialVillages={cards} initialSession={sessionUser} />;
}
