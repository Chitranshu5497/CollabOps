
import { performance } from "node:perf_hooks";
import prisma from "../../config/prisma";
import redis from "../../config/redis";

export const globalSearch = async (query: string, userId: string) => {
  const startTime = performance.now();

  const normalizedQuery = query.trim().toLowerCase();

  // Cache remains user-specific
  const cacheKey = `search:${userId}:${normalizedQuery}`;

  const cached = await redis.get(cacheKey);

  if (cached) {
    const latency = performance.now() - startTime;

    console.log(
      `CACHE_HIT | ${latency.toFixed(2)} ms`
    );

    return JSON.parse(cached);
  }

  const [workspaces, tasks] = await Promise.all([
    prisma.workspace.findMany({
      where: {
        AND: [
          {
            name: {
              contains: query,
              mode: "insensitive",
            },
          },
          {
            members: {
              some: {
                userId,
              },
            },
          },
        ],
      },
      take: 5,
    }),

    prisma.task.findMany({
      where: {
        AND: [
          {
            title: {
              contains: query,
              mode: "insensitive",
            },
          },
          {
            workspace: {
              members: {
                some: {
                  userId,
                },
              },
            },
          },
        ],
      },
      include: {
        workspace: true,
      },
      take: 5,
    }),
  ]);

  const result = {
    workspaces,
    tasks,
  };

  await redis.setEx(cacheKey, 300, JSON.stringify(result));

  const latency = performance.now() - startTime;

  console.log(
    `CACHE_MISS | ${latency.toFixed(2)} ms`
  );

  return result;
};
