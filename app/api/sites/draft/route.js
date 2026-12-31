import { saveDraft } from "../../../../lib/sites/actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request) { return saveDraft(request); }
