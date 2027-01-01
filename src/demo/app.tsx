import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { Activity, AppWindow, AudioLines, Bookmark, Bot, Building2, CalendarClock, Camera, ChartGantt, ChevronsUpDown, CircleDashed, Columns3, FileCode2, FilePenLine, FileSignature, FlaskConical, Gauge, GitBranch, GitFork, History, Images, Inbox, LayoutDashboard, ListChecks, ListOrdered, ListPlus, Mails, MapPinned, MessagesSquare, Mic, MonitorPlay, Network, NotebookPen, Orbit, PanelsTopLeft, Paperclip, Pause, PhoneCall, ReceiptText, RotateCcw, Route, ScatterChart, SearchCheck, Sheet, ShieldCheck, SlidersHorizontal, Spline, Split, Table2, Telescope, TestTubeDiagonal, TextCursorInput, Timer, Undo2, Users, UsersRound, Vote, Waypoints, Workflow, Wrench } from "lucide-react"

import { AgentPermissions, PermissionChanges } from "@/registry/default/components/agent-permissions"
import { AgentSteps } from "@/registry/default/components/agent-steps"
import type { AgentAnswer } from "@/registry/default/components/agent-question"
import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { DraftReview } from "@/registry/default/components/draft-review"
import type { HandoffStatus } from "@/registry/default/components/human-handoff"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { whyAsked } from "@/registry/default/lib/agent-permissions"
import { countChanges, isDoubtOpen, type DraftText } from "@/registry/default/lib/draft-changes"
import type { AffectedDecisions } from "@/registry/default/lib/affected"
import type { CheckedText } from "@/registry/default/lib/claims"
import type { CollisionDecision } from "@/registry/default/lib/agent-collision"
import { noChoice } from "@/registry/default/lib/document-conflicts"
import type { DocumentAnswers } from "@/registry/default/lib/document-check"
import type { HandoffAnswers } from "@/registry/default/lib/human-handoff"
import { readIncident } from "@/registry/default/lib/incident"
import type { RecordDecisions } from "@/registry/default/lib/record-changes"
import { cn } from "@/lib/utils"
import { components } from "@/docs/site"
import { ThemeButton } from "@/site/theme"
import { AccessDemo, accessRun, accessStart } from "@/demo/access"
import { AssumptionsDemo } from "@/demo/assumptions"
import { AttachmentsDemo } from "@/demo/attachments"
import { BoardDemo } from "@/demo/board"
import { CheckpointsDemo, startCheckpoints } from "@/demo/checkpoints"
import { ClaimsDemo, claimsRun } from "@/demo/claims"
import { AffectedDemo, priceRun } from "@/demo/affected"
import { CollisionDemo, collisionRun } from "@/demo/collision"
import { CorrectionsDemo, startLog } from "@/demo/corrections"
import { CustomerUpdate, customerUpdate } from "@/demo/customer-update"
import { DontKnowDemo, dontKnowRun, startDontKnow, useDontKnow } from "@/demo/dont-know"
import { DryRunDemo } from "@/demo/dry-run"
import { DocumentDemo, documentRun } from "@/demo/document"
import { EvidenceDemo } from "@/demo/evidence"
import { FleetDemo } from "@/demo/fleet"
import { HandoffDemo, handoffRun } from "@/demo/handoff"
import { HistoryDemo } from "@/demo/history"
import { ImagesDemo } from "@/demo/images"
import { InboxDemo } from "@/demo/inbox"
import { IncidentDemo, incidentRun, startIncident } from "@/demo/incident"
import { LiveTableDemo } from "@/demo/live-table"
import { LanesDemo } from "@/demo/lanes"
import { MapDemo } from "@/demo/map"
import { OrgDemo } from "@/demo/org"
import { MemoryDemo } from "@/demo/memory"
import { MindDemo } from "@/demo/mind"
import { ConversationDemo } from "@/demo/conversation"
import { ModelsDemo } from "@/demo/models"
import { MistakeDemo } from "@/demo/mistake"
import { NumbersDemo, numbersRun } from "@/demo/numbers"
import { OldAnswerDemo, quoteRun, startOldAnswer } from "@/demo/old-answer"
import { groups, startRules } from "@/demo/permissions"
import { PhotoDemo } from "@/demo/photo"
import { isPlanWorking, PlanDemo, planRun, planStart } from "@/demo/plan"
import { ProfileDemo } from "@/demo/profile"
import { questionRun, QuestionView } from "@/demo/question"
import { RunControlsDemo, startControlledRun } from "@/demo/run-controls"
import { QueueDemo } from "@/demo/queue"
import { PromptDemo } from "@/demo/prompt"
import { ReturnRequestDemo, returnRun } from "@/demo/return-request"
import { ReceiptDemo } from "@/demo/receipt"
import { RealityDemo } from "@/demo/reality"
import { RecapDemo } from "@/demo/recap"
import { ReplayDemo } from "@/demo/replay"
import { InViewDemo } from "@/demo/view"
import { runs, type DemoRun } from "@/demo/runs"
import { screens } from "@/demo/screens"
import { SecondOpinionDemo } from "@/demo/second-opinion"
import { Sidebar, type SidebarRun } from "@/demo/sidebar"
import { SteerDemo } from "@/demo/steer"
import { SuggestionsDemo } from "@/demo/suggestions"
import { SpendingDemo, spendingRun, spendingStart, useSpendingRun } from "@/demo/spending"
import { TeamDemo, teamRun } from "@/demo/team"
import { SearchTrailDemo } from "@/demo/search-trail"
import { SortingDemo } from "@/demo/sorting"
import { SharedDocumentDemo } from "@/demo/shared-document"
import { startLine, SurenessDemo } from "@/demo/sureness"
import { SpotCheckDemo, startSpotCheck, type SpotCheckState } from "@/demo/spot-check"
import { TestRun, type TestRunState } from "@/demo/test-run"
import { AttemptsDemo } from "@/demo/attempts"
import { addExceptions, AutonomyDemo, startAutonomy, startExceptions } from "@/demo/autonomy"
import { CallDemo } from "@/demo/call"
import { startCalls, ToolCallsDemo } from "@/demo/tool-calls"
import { TimelineDemo } from "@/demo/timeline"
import { TrailDemo } from "@/demo/trail"
import { startTwoPerson, TwoPersonDemo, twoPersonRun } from "@/demo/two-person"
import { UndoDemo } from "@/demo/undo"
import { useDemoRun } from "@/demo/use-demo-run"
import { VoiceDemo } from "@/demo/voice"
import { VoteDemo } from "@/demo/vote"

type Outcome = "done" | "rejected"

const outcomeItems = {
  done: { detail: "Done", status: "done" },
  rejected: { detail: "Rejected", status: "stopped" },
} as const

const allRuns = [...runs, documentRun, customerUpdate, questionRun, handoffRun, teamRun, collisionRun, returnRun, claimsRun, numbersRun, incidentRun, planRun, accessRun, spendingRun, dontKnowRun, priceRun, quoteRun, twoPersonRun]

/** Screens next to the runs. No page means the current run is open. */
const pages = {
  conversation: { label: "Conversation", title: "Which jar for flour?", component: "Conversation", icon: MessagesSquare },
  prompt: { label: "Prompt box", title: "Ask about stock and orders", component: "Prompt Box", icon: TextCursorInput },
  voice: { label: "Voice input", title: "Say what should happen", component: "Voice Input", icon: Mic },
  ideas: { label: "Suggested prompts", title: "Start with an idea", component: "Suggested Prompts", icon: ListPlus },
  files: { label: "File attachments", title: "Files about the warehouse", component: "File Attachments", icon: Paperclip },
  models: { label: "Model picker", title: "Choose a model", component: "Model Picker", icon: ChevronsUpDown },
  images: { label: "Image results", title: "Pictures for the lake guide", component: "Image Results", icon: Images },
  recap: { label: "Away recap", title: "While you were away", component: "Away Recap", icon: CalendarClock },
  inbox: { label: "Approvals", title: "Waiting for your approval", component: "Approval Inbox", icon: Inbox },
  board: { label: "Agent board", title: "Agents running now", component: "Agent Board", icon: Activity },
  shared: { label: "Shared document", title: "Letter to our 48 shops", component: "Shared Document", icon: FilePenLine },
  sorting: { label: "Request sorting", title: "Customer requests", component: "Request Sorting", icon: Mails },
  fleet: { label: "Fleet overview", title: "All agents this morning", component: "Fleet Overview", icon: Orbit },
  lanes: { label: "Live lanes", title: "Filling the web shop", component: "Live Lanes", icon: AudioLines },
  map: { label: "Agent map", title: "Damaged orders", component: "Agent Map", icon: MapPinned },
  queue: { label: "Task queue", title: "What agents do next", component: "Task Queue", icon: ListOrdered },
  history: { label: "Run history", title: "Run history", component: "Run History", icon: History },
  receipt: { label: "Decision receipt", title: "Decision receipt", component: "Decision Receipt", icon: ReceiptText },
  replay: { label: "Screen replay", title: "Order 40 large lids", component: "Screen Replay", icon: MonitorPlay },
  view: { label: "What it had in view", title: "What the agent had in view", component: "In View", icon: PanelsTopLeft },
  call: { label: "Call review", title: "A call from Rosa Lind", component: "Call Review", icon: PhoneCall },
  tools: { label: "Tool calls", title: "What the agent did for Ida Holm", component: "Tool Call", icon: Wrench },
  dryRun: { label: "Dry run", title: "Try it on test data first", component: "Dry Run", icon: TestTubeDiagonal },
  timeline: { label: "Run timeline", title: "Plan the fair stand", component: "Run Timeline", icon: ChartGantt },
  reality: { label: "Plan and reality", title: "Set up Hotel Seeblick", component: "Plan and Reality", icon: Route },
  controls: { label: "Run controls", title: "Move deliveries to 29 December", component: "Run Controls", icon: Pause },
  steer: { label: "Steering", title: "Order storage sets", component: "Steer Run", icon: NotebookPen },
  table: { label: "Live table", title: "Compare glass jar suppliers", component: "Live Table", icon: Table2 },
  photo: { label: "Photo check", title: "Report a damaged delivery", component: "Photo Check", icon: Camera },
  vote: { label: "Agent vote", title: "When the lamps arrive", component: "Agent Vote", icon: Vote },
  disagree: { label: "Agents disagree", title: "Leave the warehouse in Bremen", component: "Agents Disagree", icon: Split },
  attempts: { label: "Compare attempts", title: "Plan Monday’s route", component: "Compare Attempts", icon: Columns3 },
  evidence: { label: "Evidence map", title: "Beech or bamboo lids", component: "Evidence Map", icon: Network },
  search: { label: "Search trail", title: "Find a printer", component: "Search Trail", icon: Telescope },
  mind: { label: "Change of mind", title: "Who broke the lamps?", component: "Change of Mind", icon: Spline },
  assumptions: { label: "Assumptions", title: "Two more people for the warehouse", component: "Assumptions", icon: CircleDashed },
  trail: { label: "Context trail", title: "Move a delivery for Café Lindgren", component: "Context Trail", icon: Waypoints },
  checkpoints: { label: "Checkpoints", title: "Rewind “Email 212 customers”", component: "Checkpoints", icon: Undo2 },
  mistake: { label: "Trace a mistake", title: "Wrong price in a quote", component: "Mistake Trace", icon: Workflow },
  undo: { label: "Undo log", title: "What can still be undone", component: "Undo Log", icon: Timer },
  org: { label: "Org chart", title: "Who answers for which agent", component: "Agent Org Chart", icon: UsersRound },
  profile: { label: "Agent profile", title: "Agent profile", component: "Agent Profile", icon: Bot },
  corrections: { label: "Corrections", title: "What people corrected", component: "Corrections Log", icon: ListChecks },
  memory: { label: "Memory", title: "What the agent remembers", component: "Memory Review", icon: Bookmark },
  tests: { label: "Test results", title: "Test a new support prompt", component: "Test Results", icon: FlaskConical },
  spot: { label: "Spot check", title: "Emails the agent sorted last week", component: "Spot Check", icon: SearchCheck },
  permissions: { label: "Permissions", title: "What agents may do", component: "Agent Permissions", icon: ShieldCheck },
  autonomy: { label: "Autonomy", title: "How much agents do alone", component: "Autonomy Setting", icon: SlidersHorizontal },
  sheet: { label: "Living sheet", title: "Living Sheet", component: "Living Sheet", icon: Sheet },
  dashboard: { label: "Dashboard", title: "Self-Building Dashboard", component: "Self-Building Dashboard", icon: LayoutDashboard },
  browsers: { label: "Browsers", title: "Browser Control Room", component: "Browser Control Room", icon: AppWindow },
  floor: { label: "The floor", title: "The Floor", component: "The Floor", icon: Building2 },
  options: { label: "Option space", title: "Option Space", component: "Option Space", icon: ScatterChart },
  walkthrough: { label: "Code change", title: "Change Walkthrough", component: "Change Walkthrough", icon: FileCode2 },
  redline: { label: "Contract talks", title: "Redline Room", component: "Redline Room", icon: FileSignature },
  futures: { label: "Two futures", title: "Two Futures", component: "Two Futures", icon: GitFork },
  flow: { label: "Flow studio", title: "Flow Studio", component: "Flow Studio", icon: GitBranch },
  crowd: { label: "Crowd test", title: "Crowd Test", component: "Crowd Test", icon: Users },
  sureness: { label: "Sure or right", title: "Which invoices skip review", component: "Sure or Right", icon: Gauge },
}
type Page = keyof typeof pages

const pageGroups: { label: string; ids: Page[] }[] = [
  { label: "Everyday parts", ids: ["conversation", "prompt", "voice", "ideas", "files", "models", "images"] },
  { label: "Right now", ids: ["recap", "inbox", "board", "fleet", "lanes", "shared", "sorting", "map", "queue", "timeline", "reality", "controls", "steer", "floor", "browsers", "sheet", "dashboard", "redline", "options"] },
  { label: "Check the work", ids: ["table", "photo", "vote", "disagree", "attempts", "evidence", "search", "mind", "assumptions", "trail", "tools", "dryRun", "tests", "spot", "walkthrough", "crowd"] },
  { label: "Look back", ids: ["history", "replay", "view", "call", "receipt", "mistake", "checkpoints", "undo", "futures"] },
  { label: "Your agents", ids: ["org", "profile", "permissions", "autonomy", "sureness", "memory", "corrections", "flow"] },
]

/** The component each run is there to show, so it can be found by name. */
const runComponents: Record<string, string> = {
  refund: "Approval Bar",
  email: "Draft Review",
  seats: "Sources",
  [documentRun.id]: "Document Check",
  [customerUpdate.id]: "Record Changes",
  [questionRun.id]: "Agent Question",
  [handoffRun.id]: "Human Handoff",
  [teamRun.id]: "Agent Team",
  [collisionRun.id]: "Collision Warning",
  [returnRun.id]: "Conflicting Sources",
  [claimsRun.id]: "Claim Check",
  [numbersRun.id]: "Number Trace",
  [incidentRun.id]: "Incident View",
  [planRun.id]: "Plan Review",
  [accessRun.id]: "Access Request",
  [spendingRun.id]: "Spending Limit",
  [dontKnowRun.id]: "I Don’t Know",
  [priceRun.id]: "Affected List",
  [quoteRun.id]: "Stale Sources",
  [twoPersonRun.id]: "Two-Person Approval",
}

/** The name in registry.json of what is shown, such as "approval-bar". It is also the part after # in the address. */
const nameOf = (component?: string) => components.find((item) => item.title.toLowerCase() === component?.toLowerCase())?.name

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const tool =
  "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]"

export function App() {
  const [currentId, setCurrentId] = useState(runs[0]!.id)
  const [seen, setSeen] = useState<string[]>([])
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const [drafts, setDrafts] = useState<Record<string, DraftText>>({})
  const [answer, setAnswer] = useState<AgentAnswer>()
  const [documentAnswers, setDocumentAnswers] = useState<DocumentAnswers>({})
  const [recordDecisions, setRecordDecisions] = useState<RecordDecisions>({})
  const [affectedDecisions, setAffectedDecisions] = useState<AffectedDecisions>({})
  const [oldAnswer, setOldAnswer] = useState(startOldAnswer)
  const [twoPerson, setTwoPerson] = useState(startTwoPerson)
  const [handoffStatus, setHandoffStatus] = useState<HandoffStatus>()
  const [handoffAnswers, setHandoffAnswers] = useState<HandoffAnswers>()
  const [collisionDecision, setCollisionDecision] = useState<CollisionDecision>()
  const [documentChoice, setDocumentChoice] = useState(noChoice)
  const [checkedText, setCheckedText] = useState<CheckedText>()
  const [numbersText, setNumbersText] = useState<string>()
  const [incident, setIncident] = useState(startIncident)
  const [plan, setPlan] = useState(planStart)
  const [access, setAccess] = useState(accessStart)
  const [teamChecks, setTeamChecks] = useState<string[]>([])
  const [tests, setTests] = useState<TestRunState>({ finished: false, grades: {} })
  const [spotCheck, setSpotCheck] = useState<SpotCheckState>(startSpotCheck)
  const changeTests = useCallback((change: Partial<TestRunState>) => setTests((all) => ({ ...all, ...change })), [])
  const [checkpoints, setCheckpoints] = useState(startCheckpoints)
  const [log, setLog] = useState(startLog)
  // The count reopens the log at a mistake, even if it is the same one as before.
  const [logOpen, setLogOpen] = useState({ id: "part-refund", count: 0 })
  const [calls, setCalls] = useState(startCalls)
  const [controlled, setControlled] = useState(startControlledRun)
  const [conversationOpened, setConversationOpened] = useState(false)
  const [ideasOpened, setIdeasOpened] = useState(false)
  const [promptOpened, setPromptOpened] = useState(false)
  const [filesOpened, setFilesOpened] = useState(false)
  const [voiceOpened, setVoiceOpened] = useState(false)
  const [steerOpened, setSteerOpened] = useState(false)
  const [recapOpened, setRecapOpened] = useState(false)
  const [boardOpened, setBoardOpened] = useState(false)
  const [sharedOpened, setSharedOpened] = useState(false)
  const [sortingOpened, setSortingOpened] = useState(false)
  const [fleetOpened, setFleetOpened] = useState(false)
  const [lanesOpened, setLanesOpened] = useState(false)
  const [mapOpened, setMapOpened] = useState(false)
  const [orgOpened, setOrgOpened] = useState(false)
  const [queueOpened, setQueueOpened] = useState(false)
  const [dryRunOpened, setDryRunOpened] = useState(false)
  const [voteOpened, setVoteOpened] = useState(false)
  const [disagreeOpened, setDisagreeOpened] = useState(false)
  const [evidenceOpened, setEvidenceOpened] = useState(false)
  const [searchOpened, setSearchOpened] = useState(false)
  const [mindOpened, setMindOpened] = useState(false)
  const [assumptionsOpened, setAssumptionsOpened] = useState(false)
  const [trailOpened, setTrailOpened] = useState(false)
  const [undoOpened, setUndoOpened] = useState(false)
  const [mistakeOpened, setMistakeOpened] = useState(false)
  const [attemptsOpened, setAttemptsOpened] = useState(false)
  const [timelineOpened, setTimelineOpened] = useState(false)
  const [realityOpened, setRealityOpened] = useState(false)
  const [replayOpened, setReplayOpened] = useState(false)
  const [viewOpened, setViewOpened] = useState(false)
  const [callOpened, setCallOpened] = useState(false)
  const [tableOpened, setTableOpened] = useState(false)
  const [photoOpened, setPhotoOpened] = useState(false)
  const [imagesOpened, setImagesOpened] = useState(false)
  const [replays, setReplays] = useState(0)
  const [page, setPage] = useState<Page | null>(null)
  const [savedRules, setSavedRules] = useState(startRules)
  const [rules, setRules] = useState(startRules)
  const [reviewLine, setReviewLine] = useState(startLine)
  const [autonomy, setAutonomy] = useState({ level: startAutonomy, exceptions: startExceptions })
  // Empty while the invoice, the customer update, the question, the handoff, the team, the collision, the return request, the help page, the December numbers, the incident, the plan, the access request, the box suppliers, the unanswered question, the Team price, the Oslo quote or the Nordfracht payment are open. Those have their own views.
  const run = runs.find((item) => item.id === currentId)
  const open = allRuns.filter((item) => !outcomes[item.id])

  const select = (id: string) => {
    setSeen((ids) => [...ids, currentId])
    setCurrentId(id)
    setPage(null)
  }

  const openPage = (next: Page) => {
    setSeen((ids) => [...ids, currentId])
    setPage(next)
    if (next === "conversation") setConversationOpened(true)
    if (next === "ideas") setIdeasOpened(true)
    if (next === "prompt") setPromptOpened(true)
    if (next === "files") setFilesOpened(true)
    if (next === "voice") setVoiceOpened(true)
    if (next === "steer") setSteerOpened(true)
    if (next === "recap") setRecapOpened(true)
    if (next === "board") setBoardOpened(true)
    if (next === "shared") setSharedOpened(true)
    if (next === "sorting") setSortingOpened(true)
    if (next === "fleet") setFleetOpened(true)
    if (next === "lanes") setLanesOpened(true)
    if (next === "map") setMapOpened(true)
    if (next === "org") setOrgOpened(true)
    if (next === "queue") setQueueOpened(true)
    if (next === "dryRun") setDryRunOpened(true)
    if (next === "vote") setVoteOpened(true)
    if (next === "disagree") setDisagreeOpened(true)
    if (next === "evidence") setEvidenceOpened(true)
    if (next === "search") setSearchOpened(true)
    if (next === "mind") setMindOpened(true)
    if (next === "assumptions") setAssumptionsOpened(true)
    if (next === "trail") setTrailOpened(true)
    if (next === "undo") setUndoOpened(true)
    if (next === "mistake") setMistakeOpened(true)
    if (next === "attempts") setAttemptsOpened(true)
    if (next === "timeline") setTimelineOpened(true)
    if (next === "reality") setRealityOpened(true)
    if (next === "replay") setReplayOpened(true)
    if (next === "view") setViewOpened(true)
    if (next === "call") setCallOpened(true)
    if (next === "table") setTableOpened(true)
    if (next === "photo") setPhotoOpened(true)
    if (next === "images") setImagesOpened(true)
  }

  const setOutcomeOf = (id: string, outcome: Outcome) => setOutcomes((all) => ({ ...all, [id]: outcome }))
  const setOutcome = (outcome: Outcome) => setOutcomeOf(currentId, outcome)

  // The second approval can still finish after you open another run.
  const twoPersonOutcome = twoPerson.rejection ? "rejected" : twoPerson.result?.status === "done" ? "done" : undefined
  useEffect(() => {
    if (twoPersonOutcome) setOutcomeOf(twoPersonRun.id, twoPersonOutcome)
  }, [twoPersonOutcome])
  const dontKnow = useDontKnow()
  const spending = useSpendingRun((outcome) => setOutcomeOf(spendingRun.id, outcome))

  const action = groups.flatMap((group) => group.actions).find((entry) => entry.id === run?.permission.id)
  const reason = action ? whyAsked(action, savedRules[action.id], run?.permission.amount) : null

  const incidentFacts = readIncident(incident)

  const sidebarRun = (entry: (typeof allRuns)[number]): SidebarRun => {
    const outcome = outcomes[entry.id]
    return {
      id: entry.id,
      title: entry.title,
      component: runComponents[entry.id] ?? "",
      handled: outcome !== undefined,
      detail: entry.detail,
      status: "attention",
      ...(outcome && outcomeItems[outcome]),
      ...(entry.id === handoffRun.id && handoffStatus === "returned" && { detail: "Given back to the agent", status: "working" }),
      ...(entry.id === collisionRun.id && collisionDecision && !outcome && { detail: "Working in your order", status: "working" }),
      ...(entry.id === planRun.id && isPlanWorking(plan) && !outcome && { detail: "Working on your plan", status: "working" }),
      ...(entry.id === accessRun.id && access.grant && !access.grant.ended && { detail: "Has access for now", status: "working" }),
      ...(entry.id === accessRun.id && outcome && access.grant?.ended && access.grant.ended.reason !== "task" && { detail: "Stopped early", status: "stopped" }),
      ...(entry.id === dontKnowRun.id && !outcome && dontKnow.replied && { detail: `${dontKnow.replied} replied` }),
      ...(entry.id === dontKnowRun.id && !outcome && !dontKnow.replied && dontKnow.waitingFor && { detail: `Waiting for ${dontKnow.waitingFor}`, status: "working" }),
      ...(entry.id === spendingRun.id && spending.working && { detail: "Working", status: "working" }),
      ...(entry.id === spendingRun.id && spending.paused && { detail: "Paused at the limit" }),
      ...(entry.id === spendingRun.id && spending.run.state === "stopped" && { detail: "Stopped by you" }),
      ...(entry.id === incidentRun.id && incidentFacts.state === "stopped" && {
        // Closed is not the same as solved, so it keeps saying what is left.
        detail: `${outcome ? "Closed" : "Stopped"}${incidentFacts.openCount > 0 ? `, ${incidentFacts.openCount} still open` : ""}`,
      }),
    }
  }
  const title = page ? pages[page].title : allRuns.find((entry) => entry.id === currentId)?.title
  const component = page ? pages[page].component : runComponents[currentId]
  const componentName = nameOf(component)
  const Screen = page && page in screens ? screens[page as keyof typeof screens] : undefined

  // A link such as /demo/#agent-vote opens that component. Other components keep the first run, which uses most of the small ones.
  useEffect(() => {
    const openFromAddress = () => {
      const name = location.hash.slice(1)
      if (!name) return
      const next = (Object.keys(pages) as Page[]).find((id) => nameOf(pages[id].component) === name)
      const runId = Object.keys(runComponents).find((id) => nameOf(runComponents[id]) === name)
      if (next) openPage(next)
      else if (runId) select(runId)
    }
    openFromAddress()
    addEventListener("hashchange", openFromAddress)
    return () => removeEventListener("hashchange", openFromAddress)
  }, [])

  return (
    <div className="md:grid md:h-dvh md:grid-cols-[15.5rem_minmax(0,1fr)]">
      <Sidebar
        runs={allRuns.map(sidebarRun)}
        pageGroups={pageGroups.map(({ label, ids }) => ({ label, pages: ids.map((id) => ({ id, ...pages[id] })) }))}
        activeId={page ?? currentId}
        onOpenRun={select}
        onOpenPage={(id) => openPage(id as Page)}
      />
      <div className="m-2 flex min-w-0 flex-col overflow-hidden rounded-2xl max-md:overflow-clip border bg-background shadow-xs max-md:mt-0 md:ml-0">
        <header className="flex h-13 shrink-0 items-center gap-1 border-b pr-3 pl-5.5">
          <h1 className="truncate max-md:mr-auto text-sm font-semibold">{title}</h1>
          <span className="mr-auto ml-1.5 shrink-0 text-[0.8125rem] text-muted-foreground max-md:hidden">{component?.toLowerCase() !== title?.toLowerCase() && component}</span>
          <button
            type="button"
            className={cn(tool, page && "hidden")}
            onClick={() => {
              setSeen((ids) => ids.filter((id) => id !== currentId))
              setReplays((count) => count + 1)
              if (!run) {
                // Starts over, so the other answers can be tried too.
                if (currentId === questionRun.id) setAnswer(undefined)
                if (currentId === documentRun.id) setDocumentAnswers({})
                if (currentId === customerUpdate.id) setRecordDecisions({})
                if (currentId === priceRun.id) setAffectedDecisions({})
                if (currentId === quoteRun.id) setOldAnswer(startOldAnswer)
                if (currentId === twoPersonRun.id) setTwoPerson(startTwoPerson)
                if (currentId === teamRun.id) setTeamChecks([])
                if (currentId === collisionRun.id) setCollisionDecision(undefined)
                if (currentId === returnRun.id) setDocumentChoice(noChoice)
                if (currentId === claimsRun.id) setCheckedText(undefined)
                if (currentId === numbersRun.id) setNumbersText(undefined)
                if (currentId === incidentRun.id) setIncident(startIncident)
                if (currentId === planRun.id) setPlan(planStart)
                if (currentId === accessRun.id) setAccess(accessStart)
                if (currentId === dontKnowRun.id) dontKnow.setState(startDontKnow)
                if (currentId === spendingRun.id) spending.setRun(spendingStart)
                if (currentId === handoffRun.id) {
                  setHandoffStatus(undefined)
                  setHandoffAnswers(undefined)
                }
                setOutcomes(({ [currentId]: _, ...rest }) => rest)
              }
            }}
          >
            <RotateCcw /> Replay
          </button>
          <a href={componentName ? `/docs/components/${componentName}/` : "/docs/"} className={tool}>
            Docs
          </a>
          <ThemeButton className={tool} />
        </header>
        {/* Stays on the page while hidden, so what you marked as checked is still there when you come back. */}
        <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6", page !== "history" && "hidden")}>
          <HistoryDemo className="mx-auto max-w-200" />
        </main>
        <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "memory" && "hidden")}>
          <MemoryDemo className="mx-auto max-w-180" />
        </main>
        <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6", page !== "corrections" && "hidden")}>
          <CorrectionsDemo key={logOpen.count} log={log} onLogChange={setLog} openId={logOpen.id} className="mx-auto max-w-180" />
        </main>
        {/* These start when they are first opened, then keep running while you look at something else. */}
        {recapOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "recap" && "hidden")}>
            <RecapDemo
              outcomes={outcomes}
              onOpenRun={select}
              onOpenApprovals={() => openPage("inbox")}
              onOpenHistory={() => openPage("history")}
              onOpenBoard={() => openPage("board")}
              className="mx-auto max-w-180"
            />
          </main>
        )}
        {sharedOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "shared" && "hidden")}>
            <SharedDocumentDemo className="mx-auto max-w-240" />
          </main>
        )}
        {boardOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "board" && "hidden")}>
            <BoardDemo openRuns={open.map((entry) => entry.id)} onOpenRun={select} className="mx-auto max-w-240" />
          </main>
        )}
        {orgOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto max-md:overflow-visible px-4 py-7 max-md:px-2 md:px-6", page !== "org" && "hidden")}>
            <OrgDemo className="mx-auto max-w-300" />
          </main>
        )}
        {sortingOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "sorting" && "hidden")}>
            <SortingDemo className="mx-auto max-w-240" />
          </main>
        )}
        {fleetOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "fleet" && "hidden")}>
            <FleetDemo className="mx-auto max-w-240" />
          </main>
        )}
        {lanesOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "lanes" && "hidden")}>
            <LanesDemo className="mx-auto max-w-240" />
          </main>
        )}
        {mapOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "map" && "hidden")}>
            <MapDemo className="mx-auto max-w-240" />
          </main>
        )}
        {queueOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "queue" && "hidden")}>
            <QueueDemo className="mx-auto max-w-180" />
          </main>
        )}
        {dryRunOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "dryRun" && "hidden")}>
            <DryRunDemo className="mx-auto max-w-200" />
          </main>
        )}
        {voteOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "vote" && "hidden")}>
            <VoteDemo className="mx-auto max-w-180" />
          </main>
        )}
        {evidenceOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "evidence" && "hidden")}>
            <EvidenceDemo className="mx-auto max-w-200" />
          </main>
        )}
        {searchOpened && (
          // On a phone the whole page scrolls. Overflow here would stop the details from staying in view.
          <main className={cn("min-h-0 flex-1 overflow-auto max-md:overflow-visible px-4 py-7 max-md:px-2 md:px-6", page !== "search" && "hidden")}>
            <SearchTrailDemo className="mx-auto max-w-240" />
          </main>
        )}
        {mindOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "mind" && "hidden")}>
            <MindDemo className="mx-auto max-w-180" />
          </main>
        )}
        {disagreeOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "disagree" && "hidden")}>
            <SecondOpinionDemo className="mx-auto max-w-170" />
          </main>
        )}
        {conversationOpened && (
          <main className={cn("flex min-h-0 flex-1 flex-col", page !== "conversation" && "hidden")}>
            {/* The page scrolls on a phone, so it needs a height of its own there. */}
            <ConversationDemo className="max-md:h-[calc(100dvh-5rem)]" />
          </main>
        )}
        {promptOpened && <PromptDemo className={cn("max-md:h-[calc(100dvh-8rem)] max-md:flex-none", page !== "prompt" && "hidden")} />}
        {ideasOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:min-h-[calc(100dvh-8rem)] max-md:px-2 max-md:py-4 md:px-6", page !== "ideas" && "hidden")}>
            <SuggestionsDemo />
          </main>
        )}
        {voiceOpened && (
          <main className={cn("relative min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "voice" && "hidden")}>
            <VoiceDemo className="mx-auto max-w-170" />
          </main>
        )}
        {filesOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "files" && "hidden")}>
            <AttachmentsDemo className="mx-auto max-w-180" />
          </main>
        )}
        {steerOpened && (
          <div className={cn("flex min-h-0 flex-1 flex-col", page !== "steer" && "hidden")}>
            <SteerDemo />
          </div>
        )}
        {assumptionsOpened && (
          <div className={cn("flex min-h-0 flex-1 flex-col", page !== "assumptions" && "hidden")}>
            <AssumptionsDemo />
          </div>
        )}
        {trailOpened && (
          <div className={cn("flex min-h-0 flex-1 flex-col", page !== "trail" && "hidden")}>
            <TrailDemo />
          </div>
        )}
        {undoOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "undo" && "hidden")}>
            <UndoDemo className="mx-auto max-w-180" />
          </main>
        )}
        {mistakeOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "mistake" && "hidden")}>
            <MistakeDemo className="mx-auto max-w-245" />
          </main>
        )}
        {attemptsOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "attempts" && "hidden")}>
            <AttemptsDemo className="mx-auto max-w-190" />
          </main>
        )}
        {timelineOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "timeline" && "hidden")}>
            <TimelineDemo className="mx-auto max-w-200" />
          </main>
        )}
        {realityOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "reality" && "hidden")}>
            <RealityDemo className="mx-auto max-w-180" />
          </main>
        )}
        {viewOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "view" && "hidden")}>
            <InViewDemo className="mx-auto max-w-190" />
          </main>
        )}
        {replayOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "replay" && "hidden")}>
            <ReplayDemo className="mx-auto max-w-190" />
          </main>
        )}
        {callOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6", page !== "call" && "hidden")}>
            <CallDemo className="mx-auto max-w-190" />
          </main>
        )}
        {tableOpened && (
          // On a phone the whole page scrolls. Overflow here would stop the details from staying in view.
          <main className={cn("min-h-0 flex-1 overflow-auto max-md:overflow-visible px-4 py-7 max-md:px-2 md:px-6", page !== "table" && "hidden")}>
            <LiveTableDemo className="mx-auto max-w-280" />
          </main>
        )}
        {imagesOpened && (
          <main className={cn("min-h-0 flex-1 overflow-auto px-4 py-7 max-md:overflow-visible max-md:px-2 md:px-6", page !== "images" && "hidden")}>
            <ImagesDemo />
          </main>
        )}
        {photoOpened && <PhotoDemo className={cn(page !== "photo" && "hidden")} />}
        {page === "recap" || page === "conversation" || page === "prompt" || page === "voice" || page === "ideas" || page === "files" || page === "history" || page === "corrections" || page === "memory" || page === "steer" || page === "board" || page === "shared" || page === "sorting" || page === "fleet" || page === "lanes" || page === "map" || page === "org" || page === "queue" || page === "dryRun" || page === "vote" || page === "disagree" || page === "attempts" || page === "evidence" || page === "search" || page === "mind" || page === "assumptions" || page === "trail" || page === "undo" || page === "mistake" || page === "timeline" || page === "reality" || page === "replay" || page === "view" || page === "call" || page === "table" || page === "photo" || page === "images" ? null : page === "inbox" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <InboxDemo rules={savedRules} outcomes={outcomes} onOutcome={setOutcomeOf} onOpenRun={select} className="mx-auto max-w-180" />
          </main>
        ) : Screen ? (
          <main key={page} className="min-h-0 flex-1 overflow-auto bg-sidebar max-md:overflow-visible">
            <Suspense fallback={null}>
              <Screen />
            </Suspense>
          </main>
        ) : page === "receipt" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <ReceiptDemo className="relative mx-auto max-w-160" />
          </main>
        ) : page === "tools" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <ToolCallsDemo calls={calls} onCallsChange={setCalls} className="mx-auto max-w-180" />
          </main>
        ) : page === "controls" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <RunControlsDemo run={controlled} onRunChange={setControlled} className="mx-auto max-w-155" />
          </main>
        ) : page === "checkpoints" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <CheckpointsDemo checkpoints={checkpoints} onCheckpointsChange={setCheckpoints} className="mx-auto max-w-155" />
          </main>
        ) : page === "profile" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <ProfileDemo
              rules={savedRules}
              log={log}
              onOpenPermissions={() => openPage("permissions")}
              onOpenCorrections={(id) => {
                if (id) setLogOpen(({ count }) => ({ id, count: count + 1 }))
                openPage("corrections")
              }}
              className="mx-auto max-w-180"
            />
          </main>
        ) : page === "tests" ? (
          <TestRun state={tests} onStateChange={changeTests} />
        ) : page === "spot" ? (
          <SpotCheckDemo state={spotCheck} onStateChange={(change) => setSpotCheck((all) => ({ ...all, ...change }))} />
        ) : page === "sureness" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <SurenessDemo saved={reviewLine} onSaved={setReviewLine} className="mx-auto max-w-180" />
          </main>
        ) : page === "models" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6">
            <ModelsDemo className="mx-auto max-w-180" />
          </main>
        ) : page === "autonomy" ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <AutonomyDemo
              saved={autonomy.level}
              exceptions={autonomy.exceptions}
              onSaved={(level, next) => {
                setAutonomy((all) => ({ ...all, level }))
                setSavedRules(next)
                setRules(next)
              }}
              className="mx-auto max-w-180"
            />
          </main>
        ) : page === "permissions" ? (
          <main className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-auto px-4 py-7 md:px-6">
              <AgentPermissions groups={groups} rules={rules} onRulesChange={setRules} className="mx-auto max-w-180" />
            </div>
            <div className="px-2.5 max-md:sticky max-md:bottom-2 md:px-6">
              <PermissionChanges
                groups={groups}
                saved={savedRules}
                rules={rules}
                onSave={async (next) => {
                  await wait(700)
                  setAutonomy(({ level, exceptions }) => ({ level, exceptions: addExceptions(exceptions, savedRules, next) }))
                  setSavedRules(next)
                }}
                onDiscard={() => setRules(savedRules)}
                className="mx-auto mb-3 max-w-186 md:mb-5"
              />
            </div>
          </main>
        ) : currentId === handoffRun.id ? (
          <HandoffDemo
            key={replays}
            instant={seen.includes(handoffRun.id)}
            status={handoffStatus}
            onStatusChange={(status) => {
              setHandoffStatus(status)
              // Given back is off this person's list too. The list shows it as working.
              if (status === "solved" || status === "returned") setOutcome("done")
            }}
            answers={handoffAnswers}
            onAnswersChange={setHandoffAnswers}
          />
        ) : currentId === teamRun.id ? (
          <TeamDemo
            key={replays}
            instant={seen.includes(teamRun.id)}
            checked={teamChecks}
            onCheckedChange={setTeamChecks}
            outcome={outcomes[teamRun.id]}
            onOutcome={setOutcome}
          />
        ) : currentId === collisionRun.id ? (
          <CollisionDemo
            key={replays}
            instant={seen.includes(collisionRun.id)}
            decision={collisionDecision}
            onDecision={setCollisionDecision}
            onDone={() => setOutcomeOf(collisionRun.id, "done")}
          />
        ) : currentId === returnRun.id ? (
          <ReturnRequestDemo
            key={replays}
            instant={seen.includes(returnRun.id)}
            choice={documentChoice}
            onChoiceChange={setDocumentChoice}
            outcome={outcomes[returnRun.id]}
            onOutcome={(outcome) => setOutcomeOf(returnRun.id, outcome)}
          />
        ) : currentId === claimsRun.id ? (
          <ClaimsDemo
            key={replays}
            instant={seen.includes(claimsRun.id)}
            value={checkedText}
            onChange={setCheckedText}
            outcome={outcomes[claimsRun.id]}
            onOutcome={(outcome) => setOutcomeOf(claimsRun.id, outcome)}
          />
        ) : currentId === numbersRun.id ? (
          <NumbersDemo
            key={replays}
            instant={seen.includes(numbersRun.id)}
            text={numbersText}
            onTextChange={setNumbersText}
            outcome={outcomes[numbersRun.id]}
            onOutcome={(outcome) => setOutcomeOf(numbersRun.id, outcome)}
          />
        ) : currentId === incidentRun.id ? (
          <IncidentDemo key={replays} incident={incident} onIncidentChange={setIncident} onClosed={() => setOutcomeOf(incidentRun.id, "done")} />
        ) : currentId === planRun.id ? (
          <PlanDemo
            key={replays}
            instant={seen.includes(planRun.id)}
            state={plan}
            onStateChange={(change) => setPlan((all) => ({ ...all, ...change }))}
            outcome={outcomes[planRun.id]}
            onOutcome={(outcome) => setOutcomeOf(planRun.id, outcome)}
          />
        ) : currentId === accessRun.id ? (
          <AccessDemo
            key={replays}
            instant={seen.includes(accessRun.id)}
            state={access}
            onStateChange={setAccess}
            outcome={outcomes[accessRun.id]}
            onOutcome={(outcome) => setOutcomeOf(accessRun.id, outcome)}
          />
        ) : currentId === dontKnowRun.id ? (
          <DontKnowDemo
            key={replays}
            instant={seen.includes(dontKnowRun.id)}
            state={dontKnow.state}
            onStateChange={dontKnow.setState}
            onSolved={() => setOutcomeOf(dontKnowRun.id, "done")}
          />
        ) : currentId === spendingRun.id ? (
          <SpendingDemo key={replays} run={spending.run} onRunChange={spending.setRun} />
        ) : currentId === documentRun.id ? (
          <DocumentDemo
            key={replays}
            instant={seen.includes(documentRun.id)}
            answers={documentAnswers}
            onAnswersChange={setDocumentAnswers}
            outcome={outcomes[documentRun.id]}
            onOutcome={setOutcome}
          />
        ) : currentId === priceRun.id ? (
          <AffectedDemo
            key={replays}
            instant={seen.includes(priceRun.id)}
            decisions={affectedDecisions}
            onDecisionsChange={setAffectedDecisions}
            outcome={outcomes[priceRun.id]}
            onOutcome={setOutcome}
            onApprove={() => wait(1200)}
          />
        ) : currentId === quoteRun.id ? (
          <OldAnswerDemo
            key={replays}
            state={oldAnswer}
            onStateChange={setOldAnswer}
            outcome={outcomes[quoteRun.id]}
            onOutcome={setOutcome}
          />
        ) : currentId === twoPersonRun.id ? (
          <main className="min-h-0 flex-1 overflow-auto px-4 py-7 md:px-6">
            <TwoPersonDemo key={replays} state={twoPerson} onStateChange={setTwoPerson} className="mx-auto max-w-155" />
          </main>
        ) : currentId === customerUpdate.id ? (
          <CustomerUpdate
            key={replays}
            instant={seen.includes(customerUpdate.id)}
            decisions={recordDecisions}
            onDecisionsChange={setRecordDecisions}
            outcome={outcomes[customerUpdate.id]}
            onOutcome={setOutcome}
            onSave={() => wait(1200)}
          />
        ) : !run ? (
          <QuestionView
            key={replays}
            instant={seen.includes(questionRun.id)}
            answer={answer}
            onAnswered={setAnswer}
            outcome={outcomes[questionRun.id]}
            onOutcome={setOutcome}
          />
        ) : (
          <Run
            key={`${run.id}-${replays}`}
            run={run}
            instant={seen.includes(run.id)}
            outcome={outcomes[run.id]}
            onOutcome={setOutcome}
            draftText={drafts[run.id] ?? run.draft?.original}
            onDraftTextChange={(text) => setDrafts((all) => ({ ...all, [run.id]: text }))}
            reason={reason}
            onOpenPermissions={() => openPage("permissions")}
          />
        )}
      </div>
    </div>
  )
}

type RunProps = {
  run: DemoRun
  instant: boolean
  outcome?: Outcome
  onOutcome: (outcome: Outcome) => void
  /** The draft with the person's changes. */
  draftText?: DraftText
  onDraftTextChange: (text: DraftText) => void
  /** Why a person has to approve this, from the current permissions. */
  reason: string | null
  onOpenPermissions: () => void
}

function Run({ run, instant, outcome, onOutcome, draftText, onDraftTextChange, reason, onOpenPermissions }: RunProps) {
  const { steps, sourceIds, text, phase } = useDemoRun(run, instant)
  const [picked, setPicked] = useState<string | null>()
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")
  const changes = run.draft && draftText ? countChanges(run.draft.original, draftText) : 0
  const doubts = run.draft?.doubts?.filter((doubt) => isDoubtOpen(doubt, run.draft!.original, draftText ?? {})).length ?? 0
  const incomplete = draftText !== undefined && Object.values(draftText).some((text) => !text.trim())
  const sources = useMemo(() => run.sources.filter((source) => sourceIds.includes(source.id)), [run, sourceIds])
  // Once the answer is there, open what the agent could not check, unless the person picked something.
  const unchecked = phase === "ready" ? (run.sources.find((source) => source.checked === false)?.id ?? null) : null

  return (
    <SourcesProvider sources={sources} activeId={picked === undefined ? unchecked : picked} onActiveIdChange={setPicked}>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_19.75rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 text-xs text-muted-foreground">{run.from}</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{run.message}</p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <StreamingAnswer text={text} streaming={phase !== "ready"} />
              {phase === "ready" && run.draft && draftText && (
                <DraftReview
                  {...run.draft}
                  value={draftText}
                  onValueChange={onDraftTextChange}
                  locked={status !== "waiting"}
                  className="mt-6"
                />
              )}
            </div>
          </div>
          {phase === "ready" && (
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              <ApprovalBar
                {...run.approval}
                description={
                  <>
                    {run.draft
                      ? changes === 0
                        ? "As written by the agent."
                        : `With your ${changes === 1 ? "change" : `${changes} changes`}.`
                      : run.approval.description}
                    {reason && (
                      <span className="block">
                        {reason}{" "}
                        <button
                          type="button"
                          onClick={onOpenPermissions}
                          className="font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"
                        >
                          Change
                        </button>
                      </span>
                    )}
                  </>
                }
                warning={
                  doubts > 0 ? (
                    <>
                      {doubts} {doubts === 1 ? "thing" : "things"} in the {run.draft!.title.toLowerCase()} could not be checked.{" "}
                      <button
                        type="button"
                        onClick={() => document.querySelector("[data-doubt]")?.scrollIntoView({ block: "center", behavior: "smooth" })}
                        className="font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"
                      >
                        Show
                      </button>
                    </>
                  ) : (
                    run.approval.warning
                  )
                }
                shortcut
                disabled={incomplete}
                defaultStatus={outcome}
                onApprove={() => wait(1200)}
                onReject={() => onOutcome("rejected")}
                onStatusChange={(next) => {
                  setStatus(next)
                  if (next === "done") onOutcome("done")
                }}
                className="mx-auto max-w-161"
              />
            </div>
          )}
        </main>
        <aside aria-label="Sources" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          <h2 className="mb-2.5 px-2.5 text-[0.8125rem] font-semibold">Sources</h2>
          <SourceList />
        </aside>
      </div>
    </SourcesProvider>
  )
}
