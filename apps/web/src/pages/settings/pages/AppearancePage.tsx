import { Button, Form, Label, Radio, RadioGroup, Skeleton, Slider } from '@heroui/react';
import { Check } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useSyncExternalStore } from 'react';
import {
  ACCENTS,
  accentSwatch,
  DENSITIES,
  initAppearance,
  resetAppearance,
  setAppearance,
  useAppearance,
} from '../lib/appearance';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';

const THEMES = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
] as const;

type ThemeId = (typeof THEMES)[number]['id'];

const noopSubscribe = () => () => {};
const first = (value: number | number[]) => (Array.isArray(value) ? value[0] : value);

/** Selected tiles get an accent border; unselected ones get a hover tint (never both at once). */
const tileClass =
  'w-full rounded-2xl border border-separator transition-colors data-[selected=true]:border-accent data-[selected=true]:bg-accent/5 not-data-[selected=true]:hover:bg-default/40';

/** A tiny app window. Its title bar uses the live accent, so changing the accent updates previews too. */
function MiniWindow({ dark }: { dark: boolean }) {
  const surface = dark ? 'bg-zinc-950' : 'bg-white';
  const block = dark ? 'bg-zinc-800' : 'bg-zinc-200';

  return (
    <span className={`flex size-full gap-1.5 p-2 ${surface}`}>
      <span className={`w-1/4 rounded ${block}`} />
      <span className="flex flex-1 flex-col gap-1.5 pt-0.5">
        <span className="h-1.5 w-1/2 rounded bg-accent" />
        <span className={`h-1.5 w-full rounded ${block}`} />
        <span className={`h-1.5 w-5/6 rounded ${block}`} />
      </span>
    </span>
  );
}

function ThemePreview({ variant }: { variant: ThemeId }) {
  return (
    <span
      aria-hidden="true"
      className="relative block aspect-16/10 w-full overflow-hidden rounded-lg border border-separator"
    >
      {variant === 'system' ? (
        <>
          <MiniWindow dark={false} />
          {/* dark half fills the bottom-right triangle */}
          <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
            <MiniWindow dark />
          </span>
        </>
      ) : (
        <MiniWindow dark={variant === 'dark'} />
      )}
    </span>
  );
}

export function AppearancePage() {
  const { theme, setTheme, resolvedTheme, systemTheme } = useTheme();
  const appearance = useAppearance();

  // next-themes only knows the theme on the client; this avoids a hydration mismatch without state
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const dark = resolvedTheme === 'dark';

  // No-op if the app already called initAppearance() at startup.
  useEffect(() => initAppearance(), []);

  return (
    <Page title="Appearance" description="Theme, color and density.">
      <Form
        className="flex flex-col gap-8"
        onReset={() => {
          setTheme('system');
          resetAppearance();
        }}
      >
        <Section title="Theme" description="Choose how SLIC looks on this device.">
          {!mounted ? (
            <Skeleton className="h-36 rounded-2xl" />
          ) : (
            <RadioGroup
              aria-label="Theme"
              orientation="horizontal"
              value={theme ?? 'system'}
              onChange={setTheme}
              className="grid grid-cols-3 gap-3"
            >
              {THEMES.map((item) => (
                <Radio key={item.id} value={item.id}>
                  <Radio.Content className={`flex-col items-stretch gap-2 p-2 ${tileClass}`}>
                    <ThemePreview variant={item.id} />
                    <span className="flex items-center gap-2 px-1 pb-1">
                      <Radio.Control>
                        <Radio.Indicator />
                      </Radio.Control>
                      <Label>{item.label}</Label>
                      {item.id === 'system' && systemTheme && (
                        <span className="ml-auto text-xs capitalize text-muted">{systemTheme}</span>
                      )}
                    </span>
                  </Radio.Content>
                </Radio>
              ))}
            </RadioGroup>
          )}
        </Section>

        <Section title="Accent color" description="Used for buttons, links and focus rings.">
          {!mounted ? (
            <Skeleton className="h-24 rounded-2xl" />
          ) : (
            <RadioGroup
              aria-label="Accent color"
              orientation="horizontal"
              value={appearance.accent}
              onChange={(id) => {
                const accent = ACCENTS.find((item) => item.id === id);
                if (accent) setAppearance({ accent: accent.id });
              }}
              className="grid grid-cols-3 gap-2 sm:grid-cols-6"
            >
              {ACCENTS.map((accent) => {
                const tone = accentSwatch(accent, dark);

                return (
                  <Radio key={accent.id} value={accent.id}>
                    <Radio.Content
                      className={`group flex-col items-center gap-2 rounded-xl p-3 ${tileClass}`}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: tone.accent, color: tone.foreground }}
                        className="grid size-8 place-items-center rounded-full transition-transform group-hover:scale-110 motion-reduce:transition-none"
                      >
                        <Check
                          size={16}
                          strokeWidth={3}
                          className="opacity-0 group-data-[selected=true]:opacity-100"
                        />
                      </span>
                      <span className="text-xs font-medium">{accent.label}</span>
                    </Radio.Content>
                  </Radio>
                );
              })}
            </RadioGroup>
          )}
        </Section>

        <Section
          title="Interface"
          description="Changes apply instantly and are remembered on this device."
          action={
            <Button type="reset" size="sm" variant="tertiary">
              Reset to defaults
            </Button>
          }
        >
          <RadioGroup
            aria-label="Density"
            orientation="horizontal"
            value={appearance.density}
            onChange={(id) => {
              const density = DENSITIES.find((item) => item.id === id);
              if (density) setAppearance({ density: density.id });
            }}
            className="grid grid-cols-3 gap-2"
          >
            {DENSITIES.map((density) => (
              <Radio key={density.id} value={density.id}>
                <Radio.Content
                  className={`flex-col items-stretch gap-1 rounded-xl p-3 ${tileClass}`}
                >
                  <span className="flex items-center gap-2">
                    <Radio.Control>
                      <Radio.Indicator />
                    </Radio.Control>
                    <Label>{density.label}</Label>
                  </span>
                  <span className="pl-6 text-xs text-muted">{density.description}</span>
                </Radio.Content>
              </Radio>
            ))}
          </RadioGroup>

          <Panel>
            <div className="py-5">
              <Slider
                value={appearance.radius}
                minValue={0}
                maxValue={1}
                step={0.125}
                onChange={(value) => setAppearance({ radius: first(value) })}
              >
                <div className="flex items-center justify-between">
                  <Label>Corner radius</Label>
                  <Slider.Output />
                </div>
                <Slider.Track>
                  <Slider.Fill />
                  <Slider.Thumb />
                </Slider.Track>
              </Slider>
            </div>

            <div className="py-5">
              <Slider
                value={appearance.fontSize}
                minValue={14}
                maxValue={18}
                step={1}
                onChange={(value) => setAppearance({ fontSize: first(value) })}
              >
                <div className="flex items-center justify-between">
                  <Label>Text size</Label>
                  <Slider.Output />
                </div>
                <Slider.Track>
                  <Slider.Fill />
                  <Slider.Thumb />
                </Slider.Track>
              </Slider>
            </div>
          </Panel>
        </Section>
      </Form>
    </Page>
  );
}
