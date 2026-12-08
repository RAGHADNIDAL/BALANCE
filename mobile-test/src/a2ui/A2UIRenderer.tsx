import { Pressable, Text, View } from '../i18n/ui';
import type { ReactNode } from 'react';
import {
  Image,
  StyleSheet,
  type DimensionValue,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { COLORS } from '../constants/colors';
import { getProductImageUrl } from '../services/api';
import type { A2UIComponent, A2UISurface, SurfaceMap } from './types';
 
// Read a value from the data model, e.g. "/product/name"
function readPath(
  dataModel: Record<string, unknown>,
  path: string,
): unknown {
  return path
    .split('/')
    .filter(Boolean)
    .reduce<unknown>((current, key) => {
      if (typeof current === 'object' && current !== null) {
        return (current as Record<string, unknown>)[key];
      }
      return undefined;
    }, dataModel);
}
 
// A dynamic string is either a literal string or { path: "/..." }
function resolveText(value: unknown, surface: A2UISurface): string {
  if (typeof value === 'string') return value;
 
  if (
    typeof value === 'object' &&
    value !== null &&
    'path' in value &&
    typeof (value as { path: unknown }).path === 'string'
  ) {
    const resolved = readPath(
      surface.dataModel,
      (value as { path: string }).path,
    );
    return resolved === undefined || resolved === null
      ? ''
      : String(resolved);
  }
 
  return '';
}
 
export type A2UIActionHandler = (
  name: string,
  context: Record<string, unknown>,
) => void;
 
// Context values are literals or { path: "/..." } bindings
function resolveValue(value: unknown, surface: A2UISurface): unknown {
  if (
    typeof value === 'object' &&
    value !== null &&
    'path' in value &&
    typeof (value as { path: unknown }).path === 'string'
  ) {
    return readPath(surface.dataModel, (value as { path: string }).path);
  }
  return value;
}
 
const JUSTIFY: Record<string, ViewStyle['justifyContent']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  spaceBetween: 'space-between',
  spaceAround: 'space-around',
  spaceEvenly: 'space-evenly',
  stretch: 'flex-start',
};
 
const ALIGN: Record<string, ViewStyle['alignItems']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};
 
const IMAGE_HEIGHT: Record<string, number> = {
  icon: 64,
  avatar: 72,
  smallFeature: 80,
  mediumFeature: 140,
  largeFeature: 190,
  header: 220,
};
 
const RESIZE_MODE: Record<string, ImageStyle['resizeMode']> = {
  contain: 'contain',
  cover: 'cover',
  fill: 'stretch',
  none: 'center',
  scaleDown: 'contain',
};
 
function childIds(component: A2UIComponent): string[] {
  return Array.isArray(component.children)
    ? (component.children as unknown[]).filter(
        (item): item is string => typeof item === 'string',
      )
    : [];
}
 
function renderComponent(
  id: string,
  surface: A2UISurface,
  visited: Set<string>,
  onAction?: A2UIActionHandler,
  inRow?: boolean,
  inTile?: boolean,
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
    case 'Card': {
      const child = component.child;
      // Root = big card, card inside a Row = small tile,
      // any other nested card = a section inside the big card
      const cardStyle =
        visited.size === 0
          ? styles.card
          : inRow
            ? styles.tileCard
            : styles.sectionCard;
      return (
        <View key={id} style={cardStyle}>
          {typeof child === 'string'
            ? renderComponent(
                child,
                surface,
                path,
                onAction,
                false,
                Boolean(inRow) || Boolean(inTile),
              )
            : null}
        </View>
      );
    }
 
    case 'Column': {
      const align =
        typeof component.align === 'string'
          ? ALIGN[component.align]
          : undefined;
      const justify =
        typeof component.justify === 'string'
          ? JUSTIFY[component.justify]
          : undefined;
      return (
        <View
          key={id}
          style={[
            styles.column,
            inRow ? styles.flexChild : null,
            align ? { alignItems: align } : null,
            justify ? { justifyContent: justify } : null,
          ]}
        >
          {childIds(component).map((childId) =>
            renderComponent(childId, surface, path, onAction, false, inTile),
          )}
        </View>
      );
    }
 
    case 'Row': {
      const align =
        typeof component.align === 'string'
          ? ALIGN[component.align]
          : undefined;
      const justify =
        typeof component.justify === 'string'
          ? JUSTIFY[component.justify]
          : undefined;
      return (
        <View
          key={id}
          style={[
            styles.row,
            align ? { alignItems: align } : null,
            justify ? { justifyContent: justify } : null,
          ]}
        >
          {childIds(component).map((childId) =>
            renderComponent(childId, surface, path, onAction, true, inTile),
          )}
        </View>
      );
    }
 
    case 'Text': {
      const variant =
        typeof component.variant === 'string'
          ? component.variant
          : 'body';
      const variantStyle: TextStyle =
        textVariants[variant] ?? textVariants.body;
      const textValue = resolveText(component.text, surface);
      const fitProps = inTile
        ? {
            numberOfLines: textValue.length <= 12 ? 1 : 2,
            adjustsFontSizeToFit: true,
            minimumFontScale: 0.75,
          }
        : {};
      return (
        <Text key={id} style={[styles.text, variantStyle]} {...fitProps}>
          {textValue}
        </Text>
      );
    }
 
    case 'Image': {
      const url = getProductImageUrl(
        resolveText(component.url, surface) || null,
      );
      const variant =
        typeof component.variant === 'string'
          ? component.variant
          : 'mediumFeature';
      const height = IMAGE_HEIGHT[variant] ?? 140;
      const fit =
        typeof component.fit === 'string'
          ? component.fit
          : 'contain';
      const isThumb = variant === 'icon' || variant === 'avatar';
      const width: DimensionValue = isThumb ? height : '100%';
 
      if (!url) {
        return (
          <View
            key={id}
            style={[styles.imagePlaceholder, { height, width }]}
          >
            <Text style={styles.imagePlaceholderText}>
              No image available
            </Text>
          </View>
        );
      }
 
      return (
        <Image
          key={id}
          source={{ uri: url }}
          accessibilityLabel={resolveText(
            component.description,
            surface,
          )}
          style={[
            styles.image,
            isThumb && styles.thumb,
            inRow && !isThumb ? { height, flex: 1 } : { height, width },
          ]}
          resizeMode={RESIZE_MODE[fit] ?? 'contain'}
        />
      );
    }
 
    case 'Button': {
      const labelComponent =
        typeof component.child === 'string'
          ? surface.components[component.child]
          : undefined;
      const label =
        labelComponent && labelComponent.component === 'Text'
          ? resolveText(labelComponent.text, surface)
          : '';
      const event = (
        component.action as
          | { event?: { name?: string; context?: Record<string, unknown> } }
          | undefined
      )?.event;
      const isPrimary = component.variant === 'primary';
 
      return (
        <Pressable
          key={id}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            isPrimary ? styles.buttonPrimary : styles.buttonSecondary,
            inTile && styles.buttonCompact,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => {
            if (!event?.name || !onAction) return;
            const context: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(
              event.context ?? {},
            )) {
              context[key] = resolveValue(value, surface);
            }
            onAction(event.name, context);
          }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[
              styles.buttonText,
              isPrimary && styles.buttonTextPrimary,
            ]}
          >
            {label}
          </Text>
        </Pressable>
      );
    }
 
    case 'Divider':
      return <View key={id} style={styles.divider} />;
 
    default:
      console.warn(`A2UI: unsupported component "${component.component}"`);
      return null;
  }
}
 
type A2UIRendererProps = {
  surfaces: SurfaceMap;
  onAction?: A2UIActionHandler;
};
 
export default function A2UIRenderer({
  surfaces,
  onAction,
}: A2UIRendererProps) {
  return (
    <View>
      {Array.from(surfaces.values()).map((surface) => (
        <View key={surface.surfaceId}>
          {renderComponent('root', surface, new Set(), onAction)}
        </View>
      ))}
    </View>
  );
}
 
const textVariants: Record<string, TextStyle> = {
  h1: { fontSize: 28, fontWeight: '700' },
  h2: { fontSize: 24, fontWeight: '700' },
  h3: { fontSize: 22, fontWeight: '700' },
  h4: { fontSize: 18, fontWeight: '700' },
  h5: { fontSize: 17, fontWeight: '700' },
  caption: {
    fontSize: 12,
    color: COLORS.textSecondary,
    letterSpacing: 0.4,
  },
  body: { fontSize: 15, color: COLORS.textSecondary },
};
 
const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.sage,
    padding: 16,
    marginBottom: 12,
  },
  tileCard: {
    flex: 1,
    backgroundColor: '#F1F5EF',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  sectionCard: {
    backgroundColor: '#F4F7F2',
    borderRadius: 16,
    padding: 12,
  },
  flexChild: {
    flex: 1,
    minWidth: 0,
  },
  column: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  text: {
    color: COLORS.primary,
    fontSize: 15,
  },
  image: {
    borderRadius: 16,
    backgroundColor: '#F1F5EF',
  },
  thumb: {
    borderRadius: 14,
    flexShrink: 0,
  },
  imagePlaceholder: {
    borderRadius: 16,
    backgroundColor: '#F1F5EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlaceholderText: {
    color: '#718477',
  },
  button: {
    alignSelf: 'stretch',
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: {
    backgroundColor: COLORS.primary,
  },
  buttonSecondary: {
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  buttonCompact: {
    paddingVertical: 11,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  buttonTextPrimary: {
    color: COLORS.white,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.sage,
    marginVertical: 4,
  },
});
