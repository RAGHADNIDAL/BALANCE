import type { A2UIMessage, A2UISurface, SurfaceMap } from "./types";

// Set a value inside the data model using a JSON-pointer-like path
function setAtPath(
  root: Record<string, unknown>,
  path: string,
  value: unknown,
): Record<string, unknown> {
  if (path === "" || path === "/") {
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  }

  const keys = path.split("/").filter(Boolean);
  const next: Record<string, unknown> = { ...root };
  let cursor: Record<string, unknown> = next;

  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      cursor[key] = value;
      return;
    }
    const child = cursor[key];
    const copy =
      typeof child === "object" && child !== null
        ? { ...(child as Record<string, unknown>) }
        : {};
    cursor[key] = copy;
    cursor = copy;
  });

  return next;
}

// Turn a flat list of A2UI messages into independent surfaces
export function processMessages(messages: A2UIMessage[]): SurfaceMap {
  const surfaces: SurfaceMap = new Map();

  for (const message of messages) {
    if (message.createSurface) {
      const { surfaceId, catalogId } = message.createSurface;
      const surface: A2UISurface = {
        surfaceId,
        catalogId,
        components: {},
        dataModel: {},
      };
      surfaces.set(surfaceId, surface);
    }

    if (message.updateComponents) {
      const { surfaceId, components } = message.updateComponents;
      const surface = surfaces.get(surfaceId);
      if (!surface) {
        console.warn(`A2UI: unknown surface "${surfaceId}"`);
        continue;
      }
      for (const component of components) {
        surface.components[component.id] = component;
      }
    }

    if (message.updateDataModel) {
      const { surfaceId, path, value } = message.updateDataModel;
      const surface = surfaces.get(surfaceId);
      if (!surface) {
        console.warn(`A2UI: unknown surface "${surfaceId}"`);
        continue;
      }
      surface.dataModel = setAtPath(
        surface.dataModel,
        path ?? "/",
        value,
      );
    }

    if (message.deleteSurface) {
      surfaces.delete(message.deleteSurface.surfaceId);
    }
  }

  return surfaces;
}