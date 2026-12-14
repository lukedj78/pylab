"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CodeShowcase } from "@/components/code/code-showcase";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** The tokens the design system names in .workflow/DESIGN.md, by role. */
const SWATCHES = [
  "brand",
  "foreground",
  "muted-foreground",
  "border",
  "page",
  "background",
  "success",
  "success-soft",
  "destructive",
  "destructive-soft",
  "warning",
  "warning-soft",
  "link",
  "violet",
  "violet-soft",
  "selected",
] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card variant="plain">
      <CardHeader>
        {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
        <CardTitle render={<h2 />}>{title}</CardTitle>
        {hint ? <CardDescription>{hint}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-6">{children}</CardContent>
    </Card>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

export function DesignSystemShowcase() {
  const t = useTranslations("Dev");
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-8">
      <Toaster />
      <header className="flex flex-col gap-2">
        <Badge variant="info">/dev</Badge>
        <h1 className="text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>

      <Section title={t("colors")} hint={t("colorsHint")}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {SWATCHES.map((name) => (
            <div key={name} className="flex flex-col gap-2">
              <div
                className="h-14 rounded-md border border-border"
                style={{ background: `var(--${name})` }}
                aria-hidden="true"
              />
              <code className="font-mono text-xs text-muted-foreground">--{name}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("type")}>
        <p className="text-3xl">{t("typeSample")}</p>
        <p className="text-xl">{t("typeSample")}</p>
        <p className="text-base">{t("typeSample")}</p>
        <code className="font-mono text-sm">{t("codeSample")}</code>
      </Section>

      <Section title={t("buttons")}>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="brand">
            <Icon name="play" />
            {t("run")}
          </Button>
          <Button variant="brand">{t("continue")}</Button>
          <Button variant="outline">{t("check")}</Button>
          <Button variant="secondary">{t("tutor")}</Button>
          <Button variant="ghost">{t("retry")}</Button>
          <Button variant="destructive">{t("menuSignOut")}</Button>
          <Button variant="brand" pending>
            {t("loading")}
          </Button>
          <Button disabled>{t("disabled")}</Button>
        </div>
      </Section>

      <Section title={t("fields")}>
        <Grid>
          <Field name="dev-name">
            <FieldLabel>{t("name")}</FieldLabel>
            <Input placeholder={t("namePh")} />
            <FieldDescription>{t("nameHelp")}</FieldDescription>
          </Field>
          <Field name="dev-email-invalid" invalid>
            <FieldLabel>{t("email")}</FieldLabel>
            <Input type="email" defaultValue="luca@esempio" aria-invalid="true" />
            <FieldError>{t("emailError")}</FieldError>
          </Field>
          {/* The reason sits outside the disabled field, which dims its children below AA contrast. */}
          <div className="flex flex-col gap-2">
            <Field name="dev-email-disabled" disabled>
              <FieldLabel>{t("email")}</FieldLabel>
              <Input type="email" defaultValue="luca@esempio.it" aria-describedby="dev-email-disabled-why" />
            </Field>
            <p id="dev-email-disabled-why" className="text-sm text-muted-foreground">
              {t("emailDisabled")}
            </p>
          </div>
          <Field name="dev-otp">
            <FieldLabel>{t("otp")}</FieldLabel>
            <InputOTP maxLength={6} pattern="digits" defaultValue="48">
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <InputOTPSlot key={index} index={index} />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <FieldDescription>{t("otpHelp")}</FieldDescription>
          </Field>
          <Field name="dev-question">
            <FieldLabel>{t("question")}</FieldLabel>
            <Textarea placeholder={t("questionPh")} maxLength={500} />
            <FieldDescription>{t("questionHelp")}</FieldDescription>
          </Field>
          <Field name="dev-search">
            <FieldLabel>{t("search")}</FieldLabel>
            <Input type="search" placeholder={t("search")} />
          </Field>
          <div className="flex flex-col gap-2">
            <Label htmlFor="dev-language">{t("language")}</Label>
            <NativeSelect id="dev-language" defaultValue="it">
              <NativeSelectOption value="it">{t("italian")}</NativeSelectOption>
              <NativeSelectOption value="en">{t("english")}</NativeSelectOption>
            </NativeSelect>
          </div>
          <Field name="dev-path">
            <FieldLabel>{t("path")}</FieldLabel>
            <Select defaultValue="p2" placeholder={t("pathPh")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="p1">{t("p1")}</SelectItem>
                <SelectItem value="p2">{t("p2")}</SelectItem>
                <SelectItem value="p3">{t("p3")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </Grid>
      </Section>

      <Section title={t("choices")}>
        <Grid>
          <div className="flex flex-col gap-3">
            <Label>
              <Checkbox defaultChecked />
              {t("remember")}
            </Label>
            <Label>
              <Checkbox />
              {t("showTests")}
            </Label>
            <Label>
              <Checkbox defaultChecked="indeterminate" />
              {t("p2")}
            </Label>
            <Label>
              <Checkbox disabled />
              {t("sms")}
            </Label>
          </div>
          <Field name="dev-theme">
            <FieldLabel>{t("theme")}</FieldLabel>
            <RadioGroup defaultValue="light">
              <Label>
                <RadioGroupItem value="light" />
                {t("light")}
              </Label>
              <Label>
                <RadioGroupItem value="dark" />
                {t("dark")}
              </Label>
              <Label>
                <RadioGroupItem value="system" disabled />
                {t("system")}
              </Label>
            </RadioGroup>
          </Field>
          <div className="flex flex-col gap-4">
            <Field orientation="horizontal">
              <Switch defaultChecked />
              <FieldLabel>{t("reminder")}</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Switch />
              <FieldLabel>{t("sounds")}</FieldLabel>
            </Field>
            <Field orientation="horizontal" disabled>
              <Switch defaultChecked />
              <FieldLabel>{t("examMode")}</FieldLabel>
            </Field>
            <SegmentedControl aria-label={t("theme")} defaultValue="system">
              <SegmentedControlIndicator />
              <SegmentedControlItem value="light">{t("light")}</SegmentedControlItem>
              <SegmentedControlItem value="dark">{t("dark")}</SegmentedControlItem>
              <SegmentedControlItem value="system">{t("system")}</SegmentedControlItem>
            </SegmentedControl>
          </div>
        </Grid>
      </Section>

      <Section title={t("overlays")}>
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger variant="outline">{t("openDialog")}</DialogTrigger>
            <DialogContent closeLabel={t("retry")}>
              <DialogHeader>
                <DialogTitle>{t("dialogTitle")}</DialogTitle>
                <DialogDescription>{t("dialogBody")}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>{t("retry")}</DialogClose>
                <DialogClose render={<Button variant="brand" />}>{t("show")}</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button variant="outline" onClick={() => toast.success(t("toastOk"))}>
            {t("toastBtn")}
          </Button>
          <Button variant="outline" onClick={() => toast.error(t("toastErr"))}>
            {t("toastErrBtn")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger variant="outline">{t("menu")}</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem value="account">{t("menu")}</DropdownMenuItem>
              <DropdownMenuItem value="export">{t("menuExport")}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem value="sign-out">{t("menuSignOut")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip>
            <TooltipTrigger variant="brand">{t("run")}</TooltipTrigger>
            <TooltipContent>
              {t("tooltip")} <Kbd>⌘</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      </Section>

      <Section title={t("feedback")}>
        <Grid>
          <Alert>
            <Icon name="info" />
            <AlertTitle>{t("infoT")}</AlertTitle>
            <AlertDescription>{t("infoD")}</AlertDescription>
          </Alert>
          <Alert variant="warning">
            <Icon name="cloud-off" />
            <AlertTitle>{t("offlineT")}</AlertTitle>
            <AlertDescription>{t("offlineD")}</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <Icon name="circle-alert" />
            <AlertTitle>{t("errorT")}</AlertTitle>
            <AlertDescription>{t("errorD")}</AlertDescription>
          </Alert>
          <Alert variant="success">
            <Icon name="circle-check" />
            <AlertTitle>{t("doneT")}</AlertTitle>
            <AlertDescription>{t("doneD")}</AlertDescription>
          </Alert>
        </Grid>
        <div className="flex flex-wrap gap-2">
          <Badge>{t("estimate")}</Badge>
          <Badge variant="success">P3</Badge>
          <Badge variant="destructive">{t("errorT")}</Badge>
          <Badge variant="violet">{t("tutor")}</Badge>
          <Badge variant="warning">{t("offlineT")}</Badge>
          <Badge variant="outline">{t("p1")}</Badge>
        </div>
      </Section>

      <Section title={t("data")}>
        <Tabs defaultValue="output">
          <TabsList aria-label={t("data")}>
            <TabsTrigger value="output">{t("tabsOutput")}</TabsTrigger>
            <TabsTrigger value="tests">{t("tabsTests")}</TabsTrigger>
            <TabsTrigger value="traceback">{t("tabsTraceback")}</TabsTrigger>
          </TabsList>
          <TabsContent value="output">
            <code className="font-mono text-sm">&gt;&gt;&gt; 6</code>
          </TabsContent>
          <TabsContent value="tests">
            <code className="font-mono text-sm">2/4</code>
          </TabsContent>
          <TabsContent value="traceback">
            <code className="font-mono text-sm">ZeroDivisionError: division by zero</code>
          </TabsContent>
        </Tabs>
        <Separator />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("colEmail")}</TableHead>
              <TableHead>{t("colRole")}</TableHead>
              <TableHead>{t("colStatus")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>
                <span className="flex items-center gap-2">
                  <Avatar size="control" role="img" aria-label="Giulia">
                    <AvatarFallback>GC</AvatarFallback>
                  </Avatar>
                  giulia@esempio.it
                </span>
              </TableCell>
              <TableCell>
                <Badge variant="secondary">user</Badge>
              </TableCell>
              <TableCell>
                <Badge variant="success">{t("active")}</Badge>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>
                <span className="flex items-center gap-2">
                  <Avatar size="control" role="img" aria-label="Paolo">
                    <AvatarFallback>PR</AvatarFallback>
                  </Avatar>
                  paolo@esempio.it
                </span>
              </TableCell>
              <TableCell>
                <Badge variant="secondary">user</Badge>
              </TableCell>
              <TableCell>
                <Badge variant="destructive">{t("suspended")}</Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Section>

      <Section title={t("code")} hint={t("codeHint")}>
        <CodeShowcase />
      </Section>

      <Section title={t("states")}>
        <Grid>
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton shape="line" className="w-[30%]" />
            <Skeleton shape="line" className="w-[70%]" />
            <Skeleton shape="line" />
            <Skeleton shape="line" className="w-[85%]" />
          </div>
          <div className="flex flex-col gap-4">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner />
              {t("loading")}
            </span>
            <span className="text-sm text-muted-foreground">{t("progress")}</span>
            <Progress value={60} aria-label={t("progress")} />
          </div>
          <Empty>
            <EmptyHeader>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h3 />}>{t("emptyT")}</EmptyTitle>
              <EmptyDescription>{t("emptyD")}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="brand">{t("continue")}</Button>
            </EmptyContent>
          </Empty>
        </Grid>
      </Section>
    </main>
  );
}
