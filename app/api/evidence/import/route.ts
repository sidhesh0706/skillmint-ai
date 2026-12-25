import { importRepository } from "@/lib/evidence/github";
import { errorResponse, limitRequests, readJson } from "@/lib/http";

export const maxDuration = 25;

export async function POST(request: Request) {
  try {
    const body = await readJson(request, 1400);
    limitRequests(request, "repository-import", 4);
    return Response.json(await importRepository(body.url));
  } catch (error) {
    return errorResponse(error);
  }
}
