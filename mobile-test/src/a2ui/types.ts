// Types for the subset of A2UI v0.9 that BALANCE supports

export interface A2UIComponent {
  id: string;
  component: string;
  [key: string]: unknown;
}

export interface A2UIMessage {
  version: "v0.9";
  createSurface?: {
    surfaceId: string;
    catalogId: string;
  };
  updateComponents?: {
    surfaceId: string;
    components: A2UIComponent[];
  };
  updateDataModel?: {
    surfaceId: string;
    path?: string;
    value?: unknown;
  };
  deleteSurface?: {
    surfaceId: string;
  };
}

export interface A2UISurface {
  surfaceId: string;
  catalogId: string;
  components: Record<string, A2UIComponent>;
  dataModel: Record<string, unknown>;
}

export type SurfaceMap = Map<string, A2UISurface>;