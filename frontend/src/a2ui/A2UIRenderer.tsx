import type { ReactNode } from "react";
import type { A2UISurface, SurfaceMap } from "./types";

// Read a value from the data model, e.g. "/product/name"
function readPath(
  dataModel: Record<string, unknown>,
  path: string,
): unknown {
  return path
    .split("/")
    .filter(Boolean)
    .reduce<unknown>((current, key) => {
      if (typeof current === "object" && current !== null) {
        return (current as Record<string, unknown>)[key];
      }
      return undefined;
    }, dataModel);
}

// A text value is either a literal string or { path: "/..." }
function resolveText(
  value: unknown,
  surface: A2UISurface,
): string {
  if (typeof value === "string") return value;

  if (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof (value as { path: unknown }).path === "string"
  ) {
    const resolved = readPath(
      surface.dataModel,
      (value as { path: string }).path,
    );
    return resolved === undefined || resolved === null
      ? ""
      : String(resolved);
  }

  return "";
}

function renderComponent(
  id: string,
  surface: A2UISurface,
  visited: Set<string>,
): ReactNode {
  const component = surface.components[id];

  if (!component) {
    console.warn(`A2UI: missing component "${id}"`);
    return null;
  }

  // Protect against circular references
  if (visited.has(id)) return null;
  const path = new Set(visited).add(id);

  switch (component.component) {
    case "Card": {
      const child = component.child;
      return (
        <div key={id} className="a2ui-card">
          {typeof child === "string"
            ? renderComponent(child, surface, path)
            : null}
        </div>
      );
    }

    case "Column": {
      const children = Array.isArray(component.children)
        ? (component.children as unknown[])
        : [];
      return (
        <div key={id} className="a2ui-column">
          {children.map((childId) =>
            typeof childId === "string"
              ? renderComponent(childId, surface, path)
              : null,
          )}
        </div>
      );
    }

    case "Text":
      return (
        <p key={id} className="a2ui-text">
          {resolveText(component.text, surface)}
        </p>
      );

    default:
      console.warn(
        `A2UI: unsupported component "${component.component}"`,
      );
      return null;
  }
}

interface A2UIRendererProps {
  surfaces: SurfaceMap;
}

export default function A2UIRenderer({ surfaces }: A2UIRendererProps) {
  return (
    <>
      {Array.from(surfaces.values()).map((surface) => (
        <div key={surface.surfaceId} className="a2ui-surface">
          {renderComponent("root", surface, new Set())}
        </div>
      ))}
    </>
  );
}