/**
 * next/server outside a request: the same exports, but work given to after()
 * is kept in a list instead of running, so a scenario decides whether it runs.
 */
import server from "next/server.js";

export const { NextResponse, NextRequest } = server as unknown as Record<string, unknown>;

type Task = () => unknown;
export const afterTasks: Task[] = [];
export const after = (task: Task) => void afterTasks.push(task);
