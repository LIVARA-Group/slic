import {
  Button,
  Card,
  Chip,
  Form,
  Label,
  Radio,
  RadioGroup,
  Separator,
  Skeleton,
  Slider,
  Switch,
} from '@heroui/react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { Page } from '../components/Page';

const ACCENTS = [
  { id: 'blue', label: 'Blue', value: null, swatch: 'bg-[oklch(0.62_0.195_254)]' },
  {
    id: 'violet',
    label: 'Violet',
    value: 'oklch(0.6 0.21 295)',
    swatch: 'bg-[oklch(0.6_0.21_295)]',
  },
  { id: 'pink', label: 'Pink', value: 'oklch(0.64 0.22 350)', swatch: 'bg-[oklch(0.64_0.22_350)]' },
  { id: 'orange', label: 'Orange', value: 'oklch(0.7 0.18 50)', swatch: 'bg-[oklch(0.7_0.18_50)]' },
  {
    id: 'green',
    label: 'Green',
    value: 'oklch(0.66 0.17 152)',
    swatch: 'bg-[oklch(0.66_0.17_152)]',
  },
] as const;

const noopSubscribe = () => () => {};
const first = (value: number | number[]) => (Array.isArray(value) ? value[0]! : value);

function setRootVar(name: string, value: string | null) {
  if (value === null) document.documentElement.style.removeProperty(name);
  else document.documentElement.style.setProperty(name, value);
}

function ThemePreview({ dark }: { dark: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex aspect-[16/10] w-full gap-2 rounded-lg border p-2 ${
        dark ? 'border-zinc-700 bg-zinc-950' : 'border-zinc-200 bg-white'
      }`}
    >
      <span className={`w-1/4 rounded ${dark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
      <span className="flex flex-1 flex-col gap-1.5 pt-0.5">
        <span className={`h-1.5 w-2/3 rounded ${dark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />
        <span className={`h-1.5 w-full rounded ${dark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
        <span className={`h-1.5 w-5/6 rounded ${dark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
      </span>
    </span>
  );
}

export function AppearanceTab() {
  const { theme, setTheme, resolvedTheme, systemTheme } = useTheme();
  // next-themes only knows the theme on the client; this avoids a hydration mismatch without state
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const followsSystem = theme === 'system';

  return (
    <Page title="Appearance" description="Theme and how SLIC looks and feels.">
      <Form
        className="flex flex-col gap-6"
        onReset={() => {
          setTheme('system');
          setRootVar('--accent', null);
          setRootVar('--focus', null);
          setRootVar('--radius', null);
          setRootVar('font-size', null);
        }}
      >
        <Card>
          <Card.Header>
            <Card.Title className="text-base font-semibold">Theme</Card.Title>
            <Card.Description>Choose how SLIC looks on this device.</Card.Description>
          </Card.Header>

          <Card.Content className="gap-5">
            {!mounted ? (
              <Skeleton className="h-32 rounded-2xl" />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Switch
                    isSelected={followsSystem}
                    onChange={(on) => setTheme(on ? 'system' : (resolvedTheme ?? 'light'))}
                  >
                    <Switch.Content>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                      <Label>Match my system</Label>
                    </Switch.Content>
                  </Switch>

                  {systemTheme && (
                    <Chip size="sm" variant="soft">
                      System is {systemTheme}
                    </Chip>
                  )}
                </div>

                <RadioGroup
                  aria-label="Theme"
                  orientation="horizontal"
                  isDisabled={followsSystem}
                  value={followsSystem ? (resolvedTheme ?? 'light') : (theme ?? 'light')}
                  onChange={setTheme}
                  className="grid grid-cols-2 gap-3"
                >
                  {(
                    [
                      { id: 'light', label: 'Light', dark: false },
                      { id: 'dark', label: 'Dark', dark: true },
                    ] as const
                  ).map((item) => (
                    <Radio key={item.id} value={item.id}>
                      <Radio.Content className="w-full flex-col items-stretch gap-2 rounded-2xl border border-separator p-2 data-[selected=true]:border-accent data-[selected=true]:bg-accent/5 data-[disabled=true]:opacity-50">
                        <ThemePreview dark={item.dark} />
                        <span className="flex items-center gap-2 px-1 pb-1">
                          <Radio.Control>
                            <Radio.Indicator />
                          </Radio.Control>
                          <Label>{item.label}</Label>
                        </span>
                      </Radio.Content>
                    </Radio>
                  ))}
                </RadioGroup>
              </>
            )}
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title className="text-base font-semibold">Interface</Card.Title>
            <Card.Description>
              These apply instantly. Use Reset to go back to defaults.
            </Card.Description>
          </Card.Header>

          <Card.Content className="gap-6">
            <RadioGroup
              aria-label="Accent color"
              defaultValue="blue"
              className="flex-col gap-3"
              onChange={(id) => {
                const accent = ACCENTS.find((item) => item.id === id);
                setRootVar('--accent', accent?.value ?? null);
                setRootVar('--focus', accent?.value ?? null);
              }}
            >
              <Label>Accent color</Label>
              <div className="flex flex-wrap gap-3">
                {ACCENTS.map((accent) => (
                  <Radio key={accent.id} value={accent.id} aria-label={accent.label}>
                    <Radio.Content className="group">
                      <span
                        className={`block size-8 rounded-full ring-offset-2 ring-offset-background transition-shadow group-data-[focus-visible=true]:ring-2 group-data-[focus-visible=true]:ring-focus group-data-[selected=true]:ring-2 group-data-[selected=true]:ring-foreground ${accent.swatch}`}
                      />
                    </Radio.Content>
                  </Radio>
                ))}
              </div>
            </RadioGroup>

            <Separator />

            <Slider
              defaultValue={0.5}
              minValue={0}
              maxValue={1}
              step={0.125}
              onChange={(value) => setRootVar('--radius', `${first(value)}rem`)}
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

            <Slider
              defaultValue={16}
              minValue={14}
              maxValue={18}
              step={1}
              onChange={(value) => setRootVar('font-size', `${first(value)}px`)}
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
          </Card.Content>

          <Card.Footer className="justify-end">
            <Button type="reset" variant="tertiary">
              Reset to defaults
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </Page>
  );
}
