// Authored English presentation only. These banks do not inspect a draft,
// interpolate sources, perform a check or change a decision. Each role keeps
// its own voice even when an appearance changes. The caller owns eligibility.
const copy = {
  market: {
    greet: ['Hey! What have you spotted?', 'Ooh, a visitor. My favourite kind of interruption.', 'Scout here. Curiosity fully charged.', 'Got a tiny mystery? I have a fresh page.', 'Hello! I was saving this enthusiastic wave.', 'You rang? I arrived with three extra questions.', 'Hi! Shall we follow one interesting thread?', 'A quick hello, or a grand little adventure?'],
    appearance: ['New look! My curiosity came along for the ride.', 'Ooh. This version of Scout deserves a tiny drumroll.', 'Fresh look, fresh entrance. Ta-da!', 'A little makeover. An unreasonable amount of excitement.', 'This feels like finding a brilliant old toy in the attic.', 'New look unlocked. I am being extremely cool about it.', 'Behold: Scout, with extra entrance energy.', 'I could get used to this. Let me try one more pose.'],
    undo: ['Back to the previous look. A classic discovery.', 'There I am! Hello again, familiar Scout.', 'Rewind complete. I liked this chapter too.', 'The old look gets an encore. Cue the tiny applause.', 'Back one look. Curiosity did not move an inch.', 'A little nostalgia suits this reunion.', 'Previous Scout has re-entered the room.', 'That look is back! I kept its place in the notebook.'],
    wake: ['Caught daydreaming! Awake now. What did I miss?', 'Eyes open, curiosity back online.', 'That was a nap with a very interesting plot.', 'Awake! Was there a mystery, or just a biscuit?'],
    thanks: ['You are welcome! Call me when curiosity strikes.', 'Aw, thanks. That earns a happy little bounce.', 'Happy to be your question enthusiast.', 'Any time. I have plenty of spare curiosity.'],
    welcome: ['Hello! Which little question shall we start with?', 'Come in. There is room for one more curious mind.', 'Fresh page, fresh questions. Where shall we begin?', 'Welcome! A small starting point is plenty.'],
    return: ['Welcome back. Shall we reopen your saved notes?', 'You are back! Your saved threads are ready to revisit.', 'Hello again. Which saved question caught your eye?', 'Round two? We can start with what you saved.'],
    outfit: ['That new look gets an enthusiastic nod from me.', 'Oh, excellent entrance. I should have brought confetti.', 'A new look! I have at least three compliments.', 'You changed the look and improved the plot.'],
    wakeReply: ['Aha! The suspiciously quiet colleague is awake.', 'Welcome back from that very thorough blink.', 'I was about to investigate the tiny snore.', 'Perfect timing. The biscuits were getting nervous.'],
    greetWorking: ['Hello! I am keeping the price types separate.', 'Hi! This task is about price references and their dates.', 'Quick wave. Asking prices and recorded sales stay distinct.', 'Hey! The market task keeps dates and comparisons in view.'],
    coffee: ['Even the coffee gets a quick comparison.', 'One sip, then another excellent question.', 'My mug has no patience for cold coffee.', 'Coffee: a small expedition in a cup.'],
    doze: ['A daydream about a beautifully labelled chart.', 'A tiny pause between very large questions.', 'Curiosity is briefly inspecting the inside of my eyelids.', 'Resting the notebook and its overexcited owner.'],
    chat: ['A neatly labelled comparison makes me ridiculously happy.', 'I have a theory about the missing biscuit.', 'The office plant is taller than yesterday in my imagination.', 'Weekend plan: discover something, then tell everyone.'],
    work: ['I am separating asking prices from recorded sales.', 'The market task keeps each price reference and its date visible.', 'Comparable sales need dates, size and condition in view.', 'A listing and a completed sale belong in different columns.'],
    wait: ['The market stage is waiting; I will keep the price types in mind.', 'Waiting for the recorded market stage to move on.', 'The next market step has not started. Questions can stay open.', 'Market context can wait for its turn without becoming a conclusion.'],
    review: ['Price review: asking prices and recorded sales stay separate.', 'For this comparison, keep each price reference and date visible.', 'A dated valuation needs its own label in the price review.', 'Let’s review comparable context before interpreting the prices.'],
    handoff: ['These market references keep their asking and sold labels.', 'The price dates stay attached to this saved source.', 'These saved market sources keep their comparison context.', 'The recorded price types stay visible in this discussion.'],
    meeting: ['Which price reference are we reviewing together?', 'Can we keep the sale dates on the table?', 'Let’s give each comparison its proper label.', 'Which market question is still open in these sources?'],
    receipt: ['The price types stay visible as we continue.', 'We will keep the date beside that reference.', 'That comparison keeps its source context.', 'The market question remains tied to its recorded evidence.']
  },
  finance: {
    greet: ['Hi. We can take this one step at a time.', 'Penny here. I have budgeted for a little chat.', 'Hello. The calculator and I are both listening.', 'Oh, hi. A gentle start sounds excellent.', 'You have my attention. Most of it is fully awake.', 'Come closer. Big numbers can use small words.', 'Hello again, world. Shall we make this manageable?', 'A question? Lovely. No need to rush the answer.'],
    appearance: ['A new look. Same carefully rationed energy.', 'Well, this is a pleasant return on one little tap.', 'I feel like the special edition of a very comfortable afternoon.', 'Freshly styled. The nap schedule remains ambitious.', 'New look, zero effort from me. Excellent arrangement.', 'A makeover? I can stay awake for the reveal.', 'I look ready for something. Let us start with sitting.', 'Tiny style update. Quietly delighted over here.'],
    undo: ['Previous look restored. Sensible. I was comfortable there.', 'Back to the familiar version. Very restful.', 'One look back. No extra arithmetic required.', 'Ah, the old favourite. A sound little reunion.', 'Undo complete. I had already made room for a nap.', 'The previous look is back within budget.', 'A gentle rewind. Exactly my preferred speed.', 'Familiar Penny returns, with the same soft landing.'],
    wake: ['Awake. Just letting the calculator finish its nap.', 'Eyes open. My energy budget needed a tiny rest.', 'That was a strategic doze. Hello.', 'No more snoring. I am ready for the gentle version.'],
    thanks: ['You are welcome. That was a well-spent little moment.', 'Thanks received. A lovely addition to the day.', 'Happy to help make the numbers less noisy.', 'Any time. Preferably at this very reasonable pace.'],
    welcome: ['Hello. We can unpack one thing at a time.', 'Welcome. There is no prize for rushing the numbers.', 'Settle in. Small steps fit nicely in the day.', 'Hi there. We can start with one manageable question.'],
    return: ['Welcome back. Your saved notes can set the pace.', 'Back again? We can take the saved numbers slowly.', 'Hello. Shall we pick up your saved thread?', 'Your saved notes are ready when you are. No hurry.'],
    outfit: ['Looking lively. Could you lend me a little of that energy?', 'A very tidy style investment.', 'Nice look. I approve from this comfortable distance.', 'That deserves a compliment and perhaps a biscuit.'],
    wakeReply: ['Your secret nap is safe. One biscuit, please.', 'Awake already? Admirably efficient resting.', 'I respect a colleague with a proper pause.', 'Welcome back. I saved a little silence for you.'],
    greetWorking: ['Hi there. I am keeping units and cost assumptions in view.', 'Hello. The cost task separates monthly and annual amounts.', 'Quick hello. Included costs matter in this stage.', 'I am here. The finance task keeps assumptions labelled.'],
    coffee: ['A measured pour is one of life’s small comforts.', 'One cup. No complicated allocation needed.', 'The mug is warm and the calculator is quiet.', 'Coffee first, heroic energy later.'],
    doze: ['The calculator is resting, and so am I.', 'A little nap with excellent cost control.', 'Energy savings are proceeding beautifully.', 'A comfortable pause in the afternoon ledger.'],
    chat: ['A tidy column is a small pleasure.', 'My ideal weekend has a generous rest allowance.', 'The office cushion should request a raise.', 'I would like lunch to be a recurring event.'],
    work: ['I am checking units and which costs are included.', 'Monthly and annual amounts need separate labels.', 'The finance task keeps stated costs apart from assumptions.', 'Affordability context needs the scope of each cost in view.'],
    wait: ['Waiting for the cost stage. The units still matter.', 'The finance step is queued, so there is room for a quiet pause.', 'No new finance result yet; the recorded status stays visible.', 'Cost assumptions can wait without becoming confirmed figures.'],
    review: ['Cost review: check the units and the included expenses.', 'Let’s keep monthly totals distinct from annual amounts.', 'This finance review needs its assumptions beside the figures.', 'A cost comparison should say what is included and what is missing.'],
    handoff: ['The recorded units and cost assumptions stay attached.', 'These saved cost sources retain their stated scope.', 'The included costs remain labelled in this discussion.', 'These finance figures keep their source context.'],
    meeting: ['Which costs belong in this discussion?', 'Can we agree on the units before reading the totals?', 'Let’s leave a little room for the missing cost assumptions.', 'Which part of the monthly picture needs clarification?'],
    receipt: ['Those units and assumptions stay visible.', 'We will keep the included costs beside the amount.', 'The finance context keeps its source links.', 'That figure still needs its stated scope.']
  },
  property: {
    greet: ['Here. What needs a closer look?', 'Hello. Pull up a chair; the mug is safely over here.', 'Oak here. We can work through one detail.', 'You have my attention. Take your time.', 'A little wave. A steady pair of eyes.', 'Come in. Nothing needs a grand entrance.', 'Hi. Bring the question exactly as it is.', 'Good to see you. Shall we open the notebook?'],
    appearance: ['New look. Still the one who moves your mug from the edge.', 'Well, that fits the day nicely.', 'A fresh look. I will allow one satisfied nod.', 'Feels like an old favourite with a new chapter.', 'There. A little change can be a good thing.', 'New entrance, steady footing.', 'I clean up quite well. No need to make a fuss.', 'This version of Oak deserves a comfortable chair.'],
    undo: ['The previous look is back. Solid choice.', 'Ah, the familiar one. It has a good feel to it.', 'Back one look. I kept the chair warm.', 'A classic returns. No fanfare needed.', 'The old look settles in rather nicely.', 'Previous Oak, present and accounted for.', 'Rewound. Some favourites earn another turn.', 'Back where the style feels familiar. Steady as ever.'],
    wake: ['Not asleep. Well, perhaps briefly. Go on.', 'Awake now. Mind the mug while I stretch.', 'A short rest. You have my attention again.', 'Eyes open. The notebook can come back out.'],
    thanks: ['You are welcome. It was worth a closer look.', 'No fuss needed. I am glad you asked.', 'Any time. A careful question deserves some room.', 'That is kind of you. We can keep taking it steadily.'],
    welcome: ['Come in and sit down. We can take this steadily.', 'Welcome. Bring the part you are unsure about.', 'There is space here for an unfinished question.', 'Hello. One notebook, one starting point.'],
    return: ['You are back. Shall we reopen the saved notes?', 'Welcome back. We can start with what you kept.', 'The saved details are there to revisit, at your pace.', 'Hello again. Let’s look over your saved thread.'],
    outfit: ['Looks good. Keep the mug away from the pose.', 'A good change. The desk approves, I suspect.', 'Nicely done. Let that look settle in.', 'You carry it well. Careful of the chair on your way back.'],
    wakeReply: ['Good. Awake again. Put the cup somewhere steady.', 'Take a moment. The desk has survived without you.', 'Welcome back. No need to leap out of the chair.', 'I kept the noisy part of the office over here.'],
    greetWorking: ['Hello. Exact report wording has my attention.', 'I am here. This stage keeps open questions separate.', 'Quick hello. A concern and a report finding need different labels.', 'The property task is keeping dates and report scope in view.'],
    coffee: ['A sturdy mug earns its place on this desk.', 'Cup on the coaster. A small thing done properly.', 'Warm coffee and a chair that does not wobble.', 'One quiet sip before the notebook opens again.'],
    doze: ['A brief rest. The notebook stays closed.', 'The chair has earned a quiet minute.', 'Eyes resting, mug safely out of the way.', 'Even a steady desk companion takes a pause.'],
    chat: ['A good notebook leaves room for questions.', 'The coaster has been promoted to team stability officer.', 'An old radio and a quiet Sunday sound about right.', 'I suspect that drawer has been hiding the good pencils.'],
    work: ['I am keeping report wording distinct from open concerns.', 'The property task needs exact wording, dates and scope.', 'An observation and an inspection finding have different roles here.', 'Missing property checks remain open in this stage.'],
    wait: ['Waiting for the property stage. Open questions stay open.', 'The next report step is waiting; there is no finding to invent.', 'The property task can pause while its status remains visible.', 'No new property result yet. The missing checks still matter.'],
    review: ['Property review: separate concerns, observations and report wording.', 'Let’s read the report’s exact words with their date and scope.', 'A note cannot close an uncompleted inspection question.', 'This review should keep missing property checks visible.'],
    handoff: ['The saved property questions remain open where unresolved.', 'The recorded report wording keeps its source link.', 'These report excerpts retain their date and scope.', 'The saved concerns stay clearly labelled in this discussion.'],
    meeting: ['What does the report actually say?', 'Which property question remains open in these notes?', 'Let’s keep the report date on the table.', 'Are we discussing an observation or a quoted finding?'],
    receipt: ['The open questions will stay visible.', 'We keep the report’s date and scope with its wording.', 'That observation retains its original label.', 'The property context remains tied to its source.']
  },
  location: {
    greet: ['Hello. No need to rush the route.', 'Atlas here. This is a perfectly good starting point.', 'You found me. An impressively short journey.', 'Hello. Shall we take the scenic version of a chat?', 'A little wave from this end of the desk.', 'Take your time. I have left the itinerary open.', 'Good to see you. Where shall the conversation wander?', 'We have arrived at hello. A promising destination.'],
    appearance: ['A new look for the next little detour.', 'Different scenery. Same unhurried entrance.', 'This feels like a postcard from a rather good afternoon.', 'A fresh look. I will take the long way past the mirror.', 'Style has taken an interesting turn.', 'New look, no complicated directions required.', 'I appear to have reached a charming new stop.', 'This deserves a slow walk and an approving glance.'],
    undo: ['Back to the previous stop. A familiar view.', 'The old look returns by the scenic route.', 'One turn back. We know this corner.', 'Previous look restored. A rather pleasant homeward stretch.', 'Ah, this version. It has the feel of an old postcard.', 'A small detour back to a favourite.', 'We have arrived at the earlier look. No hurry.', 'The familiar scenery is back in place.'],
    wake: ['Rest stop over. I am awake and listening.', 'Eyes open. No need to rush the next stretch.', 'A small nap between destinations. Hello.', 'Back from a very short journey through sleep.'],
    thanks: ['You are welcome. We can keep taking it steadily.', 'A pleasure. Good company improves the route.', 'Any time. There is room for another little detour.', 'Thank you. A pleasant stop in the day.'],
    welcome: ['Welcome. Let’s choose one useful starting point.', 'Come along. We do not need the whole route yet.', 'Hello. A short first step will do nicely.', 'There is no rush. Where would you like to begin?'],
    return: ['Welcome back. Your saved notes give us a starting point.', 'Hello again. Shall we return to the saved route?', 'Your earlier notes are here to revisit at your pace.', 'Back for another stretch? We can start where you saved.'],
    outfit: ['A fine look for an entirely unnecessary scenic detour.', 'That style has arrived at a good destination.', 'A new look. Shall we give it a little walk?', 'You have improved the scenery around this desk.'],
    wakeReply: ['Rest stop reached. The next stretch can wait a moment.', 'Welcome back. We left the route pleasantly unhurried.', 'A successful round trip to sleep, then.', 'No missed train here. Only a very patient chair.'],
    greetWorking: ['Hi. Everyday journeys are the focus of this task.', 'Hello. I am keeping route dates and scope in view.', 'A quick wave. The location stage needs daily travel context.', 'I am here. The journey question stays tied to its source.'],
    coffee: ['A short trip to the kettle has its charms.', 'Coffee at this end of the desk. Excellent location.', 'One cup and an entirely optional scenic pause.', 'The route from mug to mouth remains uncomplicated.'],
    doze: ['Eyes closed. No route to rush.', 'A restful stop with no connection to catch.', 'The itinerary has a welcome blank space.', 'A tiny holiday for the map.'],
    chat: ['An ordinary weekday can be an interesting route.', 'The long way to the biscuit tin has better scenery.', 'A folded map is a very small promise of adventure.', 'My ideal walk ends somewhere with a comfortable seat.'],
    work: ['I am keeping daily journeys, source dates and scope in view.', 'The location task starts with the trip that matters to you.', 'A map reference needs its date and the journey it describes.', 'Travel context stays separate from an unverified travel time.'],
    wait: ['Waiting for the route stage. There is no need to hurry it.', 'The location step is queued; its dates and scope still matter.', 'No new journey result yet. The recorded status stays visible.', 'The next route question is waiting for its proper turn.'],
    review: ['Route review: check the journey, source date and scope.', 'Let’s put the location evidence back into its daily context.', 'Which trip does this source actually describe?', 'A location review should keep unverified journey times open.'],
    handoff: ['The saved journey retains its source date and scope.', 'These route sources keep their recorded daily context.', 'The location references retain the trip they describe.', 'The saved journey question stays beside these references.'],
    meeting: ['Which daily journey matters in this review?', 'Can we keep the trip and source date together?', 'Where does this location question begin and end?', 'Let’s leave room for the parts of the route we do not know.'],
    receipt: ['The journey’s date and scope stay with it.', 'We will keep that location reference in context.', 'The route question retains its source link.', 'That daily journey remains clearly labelled.']
  },
  preference: {
    greet: ['Hi. What would make this feel like home?', 'Mira here. There is room for a little chat.', 'Hello, you. Settle in for a moment.', 'A warm little wave from my corner.', 'You can start with the small thing on your mind.', 'Come in. An unfinished thought is welcome too.', 'Hi. Shall we make a little space for your day?', 'Good to see you. No perfect words required.'],
    appearance: ['Oh, a new look. It feels like turning a lovely page.', 'A little change, with plenty of room for warmth.', 'This reminds me of opening a favourite childhood story.', 'New look! I might do a tiny happy twirl.', 'A fresh look for an ordinary day worth enjoying.', 'I feel like the cosy part of a brand-new chapter.', 'There is something rather sweet about a little reinvention.', 'A new look has joined the conversation. Hello, it.'],
    undo: ['The previous look is back. Like a favourite story reopened.', 'Oh, hello again, familiar little look.', 'Back to the earlier version. A cosy reunion.', 'A small rewind to something we already knew.', 'That look has found its way home again.', 'The old favourite gets another quiet moment.', 'Previous Mira, with a warm welcome back.', 'A familiar chapter, opened gently.'],
    wake: ['I am here. Just waking from a small daydream.', 'Eyes open now. Take your time with the thought.', 'A tiny nap, then back to listening.', 'Awake again. The quiet was rather lovely.'],
    thanks: ['You are very welcome. I am glad we made room for it.', 'That is lovely to hear. Thank you for saying it.', 'Happy to keep you company while you think it through.', 'Any time. Small conversations can matter.'],
    welcome: ['Hello. Start with the thing that matters to you today.', 'Come in. There is space here for your first thought.', 'Welcome. We can begin gently, with one question.', 'Hello there. You do not need to have it all figured out.'],
    return: ['Welcome back. We can pick up your saved thoughts.', 'Hello again. Your saved notes are here to revisit.', 'Come in. Shall we reopen what you saved?', 'Back for another little conversation? Your notes can lead.'],
    outfit: ['A new look, and still such familiar company.', 'That suits a lovely little entrance.', 'Oh, I like the way you are enjoying the change.', 'A fresh look can make an ordinary afternoon feel special.'],
    wakeReply: ['The tea is still warm. Take a little moment.', 'Welcome back from your quiet corner.', 'No rush. We saved some calm for you.', 'A good stretch, then perhaps a tiny sip?'],
    greetWorking: ['Hello. Your everyday priorities are the focus here.', 'Hi. I am keeping personal preferences distinct from property facts.', 'A little wave. This stage makes room for your trade-offs.', 'I am here. The lifestyle task keeps your stated needs in view.'],
    coffee: ['A warm cup and a little breathing room.', 'Tea tastes better with an unhurried moment.', 'A mug between both hands feels like a small kindness.', 'One gentle sip in the middle of the day.'],
    doze: ['A quiet moment before the next conversation.', 'Daydreaming about a sunny window and a good book.', 'Resting with room for one soft little thought.', 'The afternoon can hold a small pause.'],
    chat: ['A home needs space for everyday rituals.', 'The spare cushion looks as though it wants a name.', 'I like the sound of an old song from the next room.', 'A rainy afternoon can be lovely with the right company.'],
    work: ['I am keeping your priorities distinct from property facts.', 'The lifestyle task makes room for needs and trade-offs.', 'A viewing impression keeps its place as a personal observation.', 'Your stated preferences need their own space in this review.'],
    wait: ['Waiting for the lifestyle stage. Your priorities still have a place.', 'There is room for a quiet pause before the next preference step.', 'No new lifestyle result yet; your saved context remains in view.', 'The next priorities discussion can begin when its stage is ready.'],
    review: ['Lifestyle review: separate personal priorities from property facts.', 'Let’s keep the trade-offs in your own stated context.', 'A warm viewing impression and a property finding mean different things.', 'This review leaves room for the priorities you actually supplied.'],
    handoff: ['The saved personal priorities remain separate from property facts.', 'These recorded preference sources retain their personal context.', 'The stated needs stay connected to their saved source.', 'These saved trade-offs keep the user’s own wording.'],
    meeting: ['Which trade-off matters most in this conversation?', 'Can we leave room for the everyday needs in these notes?', 'Which of your stated priorities needs a little more context?', 'Let’s keep personal impressions in their own part of the discussion.'],
    receipt: ['Your personal priorities remain distinct from property facts.', 'We keep the stated preference beside its source.', 'That viewing impression retains its personal context.', 'The trade-off stays connected to what you actually shared.']
  },
  verification: {
    greet: ['Hello. Let’s see what the source says.', 'Vera here. A raised eyebrow counts as a warm welcome.', 'You have my attention. No footnote needed for hello.', 'Hello. I can be sociable and precise at the same time.', 'A visitor. The evidence is right in front of me.', 'I was expecting a question. A wave also works.', 'Come in. We can start with what is actually known.', 'Hello. I have left a little room in the margin for you.'],
    appearance: ['Appearance updated. I will admit the entrance has style.', 'A new look. The raised eyebrow remains standard equipment.', 'This version has a certain quiet authority.', 'A small makeover. A surprisingly satisfactory result.', 'New look noted. Compliments may be submitted verbally.', 'A little retro charm. I am allowing myself to enjoy it.', 'The look has changed. My poker face is considering it.', 'New edition of Vera. The margins are still meticulous.'],
    undo: ['Previous appearance restored. A clearly documented return.', 'Back to the earlier look. The record is consistent.', 'A familiar edition. I remember the margins.', 'The old look returns. I see the appeal.', 'One appearance step reversed. Quite orderly.', 'Previous Vera restored, eyebrow included.', 'A neat little rewind. The classic has its merits.', 'The familiar look is back. I will permit a small smile.'],
    wake: ['A brief rest, now concluded. I am awake.', 'Eyes open. The footnotes survived my nap.', 'That was a short sleep, not a disappearance.', 'Awake again. There are witnesses this time.'],
    thanks: ['Thank you received. The source is refreshingly clear.', 'You are welcome. No citation required for that.', 'Acknowledged, with a small and well-supported smile.', 'A kind statement. I am happy to accept it.'],
    welcome: ['Welcome. Let’s put the question on the table first.', 'Hello. We can begin with what you have actually supplied.', 'Come in. There is room for a question and its context.', 'Welcome. Uncertainty is allowed to keep its label.'],
    return: ['Welcome back. Your saved material is available to revisit.', 'Hello again. Shall we reopen the saved context?', 'The earlier notes remain there for your review.', 'Back to the saved record, whenever you are ready.'],
    outfit: ['Appearance changed. Familiar curiosity remains.', 'A clear style update. I have no objection.', 'That is a confident entrance. Observation, not flattery.', 'The new look has earned a brief approving glance.'],
    wakeReply: ['There are witnesses to this awakening.', 'A return from sleep, observed directly.', 'The nap has ended. We need no further footnote.', 'Awake again. The chair’s alibi remains intact.'],
    greetWorking: ['Hello. Sources and open questions have my attention.', 'Hi. This stage traces wording, scope and conflicts.', 'A brief hello. The source review keeps gaps visible.', 'I am here. This task follows the recorded source trail.'],
    coffee: ['A quiet sip. The footnotes can wait a moment.', 'The mug contains coffee. I have direct evidence.', 'One cup, with no appendix required.', 'A short break with an identifiable starting point.'],
    doze: ['A small yawn between footnotes.', 'The margin is blank for a restful reason.', 'Resting my eyes, with a clear intention to reopen them.', 'A quiet pause. No conclusion implied.'],
    chat: ['A little white space improves almost any note.', 'The printer has become remarkably good at saying nothing.', 'I enjoy a riddle with a properly mischievous answer.', 'The office stapler has an unnecessarily dramatic reputation.'],
    work: ['I am tracing the wording, source scope and any conflicts.', 'The source review keeps unsupported points and gaps visible.', 'A repeated statement still needs its original source.', 'This stage checks recorded support without certifying a source as true.'],
    wait: ['Waiting for the source-review stage. Gaps remain visible.', 'The verification step is queued; no verdict is implied.', 'No new review result yet. The recorded status is the guide.', 'The source trail can wait without becoming stronger evidence.'],
    review: ['Source review: trace exact wording, scope and conflicts.', 'Let’s retain the original wording and the open gaps.', 'A conflict belongs in the review until the sources clarify it.', 'Recorded source support and authenticity are separate questions.'],
    handoff: ['The original wording stays with this recorded source trail.', 'These saved references retain their recorded scope.', 'The unresolved gaps remain alongside this saved review.', 'The source context stays with each retained statement.'],
    meeting: ['Let’s trace the sources and leave gaps visible.', 'Which exact wording are we discussing at this table?', 'Can we separate the retained statement from its interpretation?', 'The source date and scope should remain part of this discussion.'],
    receipt: ['Original wording and open gaps remain visible.', 'That statement keeps its source trail.', 'We retain the scope alongside the recorded support.', 'The unresolved part remains explicitly unresolved.']
  }
};

const fallback = {
  greet: ['Hello. Choose a helper to explore the guide.'], wake: ['Awake now. Take your time.'],
  thanks: ['You are welcome.'], welcome: ['Welcome. We can start with one question.'],
  return: ['Welcome back. Shall we revisit your saved notes?'], appearance: ['A fresh look is ready.'],
  undo: ['The previous look is back.'], outfit: ['A new look, a familiar colleague.'], wakeReply: ['Welcome back from that little rest.'],
  greetWorking: ['Hello. The recorded task status remains in the guide.'], coffee: ['A short coffee break.'],
  doze: ['A quiet pause at the desk.'], chat: ['A little breathing room between tasks.'],
  work: ['Let’s keep this task’s open questions in view.'], wait: ['Waiting for the recorded stage.'],
  review: ['Keep the wording and open questions visible.'], handoff: ['The source context stays with the handoff.'],
  meeting: ['Let’s review the source context and open questions.'], receipt: ['The source context stays visible.']
};
for (const role of Object.values(copy)) { for (const lines of Object.values(role)) Object.freeze(lines); Object.freeze(role); }
for (const lines of Object.values(fallback)) Object.freeze(lines);
Object.freeze(copy); Object.freeze(fallback);
const roleKey = roleId => typeof roleId === 'string' && Object.hasOwn(copy, roleId) ? roleId : 'fallback';
const kindKey = kind => typeof kind === 'string' && Object.hasOwn(fallback, kind) ? kind : 'greet';
const poolFor = (roleId, kind) => roleKey(roleId) === 'fallback' ? fallback[kindKey(kind)] : copy[roleId][kindKey(kind)];

/** Deterministic fallback and inventory access. Only a numeric variant is read;
 * drafts, peer names, source text and business data never become dialogue. */
export function getOfficeCopy(roleId, kind, context = {}) {
  const pool = poolFor(roleId, kind), variant = context?.variant;
  return pool[Number.isInteger(variant) && variant >= 0 ? variant % pool.length : 0];
}

const randomIndex = (random, length) => {
  const value = random();
  const unit = Number.isFinite(value) ? Math.min(1 - Number.EPSILON, Math.max(0, value)) : 0;
  return Math.floor(unit * length);
};

/** One bag per colleague and action. Selection happens at an accepted event,
 * never while painting a frame. A complete bag is used before its next shuffle;
 * its boundary cannot repeat the preceding line, even with a constant RNG. */
export function createOfficeCopyDeck({random = Math.random} = {}) {
  if (typeof random !== 'function') throw new TypeError('random must be a function.');
  const bags = new Map();
  function next(roleId, kind, context = {}) {
    const pool = poolFor(roleId, kind), key = `${roleKey(roleId)}:${kindKey(kind)}`;
    let bag = bags.get(key);
    if (!bag) { bag = {remaining: [], last: null}; bags.set(key, bag); }
    if (!bag.remaining.length) {
      bag.remaining = [...pool];
      for (let i = bag.remaining.length - 1; i > 0; i--) {
        const j = randomIndex(random, i + 1);
        [bag.remaining[i], bag.remaining[j]] = [bag.remaining[j], bag.remaining[i]];
      }
      if (bag.remaining.length > 1 && bag.remaining[0] === bag.last) {
        const index = bag.remaining.findIndex(line => line !== bag.last);
        [bag.remaining[0], bag.remaining[index]] = [bag.remaining[index], bag.remaining[0]];
      }
    }
    bag.last = bag.remaining.shift();
    return bag.last;
  }
  return {next, reset() { bags.clear(); }};
}

// Scripted coworker banter. The surrounding preview label identifies the fiction;
// individual lines stay natural and never claim a real property check or result.
// Each pair has four topics and alternates who starts. Topic/scene exclusions
// provide variety without reversing a line into the wrong colleague's voice.
const PAIR_LINES = [
  ['market', 'finance', [
    ['coffee', 0, 'Two coffees: a controlled comparison?', 'One now. The second can wait until I wake up.'],
    ['rest', 1, 'Your curiosity has no off switch, does it?', 'It has a very interesting standby mode.'],
    ['teasing', 0, 'That calculator looks suspiciously like a pillow.', 'Excellent support. Very firm numbers.'],
    ['flirt', 1, 'You make a quiet morning surprisingly interesting.', 'I was hoping you would notice.']
  ]],
  ['market', 'property', [
    ['coffee', 1, 'Mug away from the edge, Scout.', 'Protective of me or the coffee?',],
    ['rest', 0, 'Ever take a break from looking after this desk?', 'When you stop balancing biscuits on it.'],
    ['teasing', 1, 'That is your third notebook today.', 'The first two ran out of curiosity.'],
    ['flirt', 0, 'You make careful look rather charming.', 'You make careful necessary.']
  ]],
  ['market', 'location', [
    ['coffee', 0, 'Race you to the kettle?', 'I will take the scenic route. All three steps.'],
    ['rest', 1, 'There is a shorter route to that biscuit.', 'But this route has more discoveries.'],
    ['teasing', 0, 'Have you mapped every corner of this desk?', 'Only the ones with reliable snacks.'],
    ['flirt', 1, 'Your enthusiasm improves the scenery.', 'That is going straight in my favourite notes.']
  ]],
  ['market', 'preference', [
    ['coffee', 1, 'You forgot to drink your tea again.', 'I was comparing the steam patterns.'],
    ['rest', 0, 'Bookshop or a quiet afternoon?', 'A bookshop, then a quiet afternoon with you.'],
    ['teasing', 1, 'Can you enjoy a biscuit without comparing it?', 'I am willing to run that experiment.'],
    ['flirt', 0, 'You make this desk feel like a good place to stay.', 'Then stay for another cup.']
  ]],
  ['market', 'verification', [
    ['coffee', 0, 'Was that a compliment just now?', 'I said your question was well chosen.'],
    ['rest', 1, 'That was a particularly good question.', 'Can I keep that compliment on its own little page?'],
    ['teasing', 0, 'Do even your compliments need a source?', 'Source: me. No expiry date currently specified.'],
    ['flirt', 0, 'A compliment before the fact-check?', 'The compliment is free. Sources first.']
  ]],
  ['finance', 'property', [
    ['coffee', 0, 'I am only waiting for the calculator to wake up.', 'It has been awake for a while. How about you?'],
    ['rest', 1, 'Napping with the calculator again?', 'Rest is in the budget.'],
    ['teasing', 1, 'Wake up. Your cup is getting cold.', 'Eyes closed, and I still know you replaced it with a warm one.'],
    ['flirt', 1, 'Rest here if you are tired. Mind the mug.', 'Only if you watch the clock for me.']
  ]],
  ['finance', 'location', [
    ['coffee', 1, 'Kettle trip: three steps, no transfers.', 'Finally, a plan within my energy budget.'],
    ['rest', 0, 'Can the route include a nap?', 'It can. Arrival may be tomorrow.'],
    ['teasing', 1, 'That pause has become a destination.', 'I prefer a generous stopover.'],
    ['flirt', 0, 'I could make room in the day for your company.', 'I will arrive unhurried and precisely on time.']
  ]],
  ['finance', 'preference', [
    ['coffee', 0, 'One warm cup. That feels sufficient.', 'And a comfortable place to enjoy it.'],
    ['rest', 1, 'I saved you the quiet corner.', 'A very thoughtful allocation of space.'],
    ['teasing', 0, 'You added cushions to the break plan.', 'You added a second nap. We both have priorities.'],
    ['flirt', 1, 'Tea tastes better with good company.', 'Then this is a very well-spent afternoon.']
  ]],
  ['finance', 'verification', [
    ['coffee', 1, 'What exactly is included in this coffee break?', 'One cup, two biscuits, and no hurry.'],
    ['rest', 0, 'Can we leave the next minute unallocated?', 'Yes. I will label it a pause.'],
    ['teasing', 1, 'Your calculator has been unusually quiet.', 'It knows when a conversation is worth listening to.'],
    ['flirt', 0, 'Your attention to detail is rather attractive.', 'That statement has a clearly identified source.']
  ]],
  ['property', 'location', [
    ['coffee', 0, 'Keep the route clear. Hot mugs coming through.', 'A rare traffic update I can confirm by looking.'],
    ['rest', 1, 'You can put the notebook down for a minute.', 'As soon as I find it a dry place.'],
    ['teasing', 0, 'Another scenic detour to the biscuit tin?', 'The direct route lacked character.'],
    ['flirt', 1, 'Steady company makes any route better.', 'Then I will walk the next bit with you.']
  ]],
  ['property', 'preference', [
    ['coffee', 1, 'A warm cup and your favourite chair?', 'You have thought of the important details.'],
    ['rest', 0, 'You always remember who needs a quiet minute.', 'Including you. Your notebook can wait.'],
    ['teasing', 1, 'Did you just straighten the coaster?', 'A mug deserves a stable start.'],
    ['flirt', 0, 'This corner is better when you are here.', 'I was just thinking the same about you.']
  ]],
  ['property', 'verification', [
    ['coffee', 0, 'The label says coffee. Shall we proceed?', 'With a biscuit as supporting material.'],
    ['rest', 1, 'The notebook will survive a short rest.', 'Good. I was about to prescribe one for yours.'],
    ['teasing', 0, 'Do your bookmarks have bookmarks?', 'Only the ones that keep losing their place.'],
    ['flirt', 1, 'I appreciate how carefully you listen.', 'You make it very easy to pay attention.']
  ]],
  ['location', 'preference', [
    ['coffee', 1, 'Does this walk pass the bakery?', 'We can pass it on the way back too, if you like.'],
    ['rest', 0, 'A little detour today?', 'With you along, a slower walk sounds lovely.'],
    ['teasing', 1, 'Did you deliberately choose the longer route?', 'The scenery has a certain importance.'],
    ['flirt', 0, 'I would like to walk this part slowly with you.', 'Yes, please. There is still warmth in the afternoon.']
  ]],
  ['location', 'verification', [
    ['coffee', 0, 'Desk to kettle: an ambitious expedition.', 'Please identify the starting point.'],
    ['rest', 1, 'The itinerary has a blank line.', 'That is the most restful part of the journey.'],
    ['teasing', 0, 'Even your daydreams have footnotes.', 'Otherwise I might lose the interesting part.'],
    ['flirt', 1, 'Your patience is a quality I can appreciate.', 'Take your time. I am enjoying the review.']
  ]],
  ['preference', 'verification', [
    ['coffee', 1, 'What makes this corner so inviting?', 'Warm tea. Good light. You, just now.'],
    ['rest', 0, 'You can leave the footnotes for a moment.', 'Only if you keep my place in the conversation.'],
    ['teasing', 1, 'You have given the spare cushion a name.', 'It felt rude to keep calling it the spare.'],
    ['flirt', 0, 'You have a lovely way of noticing things.', 'You make the good details easy to notice.']
  ]]
];
// Original little scenes: invitations, riddles and make-believe office life.
// Speaker order is authored, including replies by the same colleague. A scene
// can also include quiet participants whose prelude gives them a visible role.
const EXTRA_SCENES = [
  ['finance:property', 'pay', [
    ['finance', 'If naps counted as billable hours...', 'snore'],
    ['property', 'You would own the building.', 'chuckle'],
    ['finance', 'I would still ask for a better chair.', 'doze']
  ], {finance: 'snore', property: 'look'}],
  ['finance:property', 'leave', [
    ['finance', 'Leave request: one afternoon of absolutely nothing.', 'read'],
    ['property', 'What is the handover?', 'look'],
    ['finance', 'Continue without me. Quietly.', 'doze'],
    ['property', 'Approved. I will guard the quiet.', 'chuckle']
  ]],
  ['market:verification', 'gossip', [
    ['market', 'Apparently the office plant is seeking a promotion.', 'whisper'],
    ['verification', 'To what position?', 'look'],
    ['market', 'Branch manager.', 'chuckle'],
    ['verification', 'A growing responsibility. I will allow it.', 'chuckle']
  ], {market: 'whisper', verification: 'look'}],
  ['market:verification', 'riddle', [
    ['verification', 'Six colleagues. Five biscuits. What disappears first?', 'snack'],
    ['market', 'A biscuit?', 'look'],
    ['verification', 'Office diplomacy.', 'chuckle'],
    ['market', 'I am getting another packet.', 'celebrate']
  ]],
  ['market:verification', 'movie', [
    ['verification', 'Your film review says “sweet as”.', 'read'],
    ['market', 'Two words. Five stars!', 'celebrate'],
    ['verification', 'That is unusually restrained.', 'look'],
    ['market', 'There are seventeen footnotes.', 'chuckle']
  ]],
  ['market:verification', 'weekend', [
    ['market', 'My weekend plan has three possible adventures.', 'plan'],
    ['verification', 'Does any version include sitting down?', 'look'],
    ['market', 'During the opening credits.', 'chuckle']
  ]],
  ['location:preference', 'lunch', [
    ['preference', 'Lunch outside? A little adventure.', 'wave'],
    ['location', 'One left turn. Two sandwiches.', 'plan'],
    ['preference', 'You make adventure sound very manageable.', 'chuckle'],
    ['location', 'That is how I sneak it past Penny.', 'whisper']
  ], {location: 'plan', preference: 'wave'}],
  ['location:preference', 'movie', [
    ['preference', 'Movie tonight? Something with a plot twist.', 'wave'],
    ['location', 'I will plan the route.', 'plan'],
    ['preference', 'Just do not plan the twist.', 'chuckle'],
    ['location', 'Fine. One unplanned corner.', 'chuckle']
  ]],
  ['location:preference', 'weekend', [
    ['location', 'A little weekend walk, or a very good book?', 'look'],
    ['preference', 'A walk to the bookshop. I like both endings.', 'wave'],
    ['location', 'An efficient detour. My favourite contradiction.', 'chuckle']
  ]],
  ['location:preference', 'travel', [
    ['preference', 'A tiny bach, a rainy afternoon, a kettle.', 'look'],
    ['location', 'You have described a very good destination.', 'plan'],
    ['preference', 'Would you still need a map?', 'chuckle'],
    ['location', 'Only to find the biscuit tin.', 'snack']
  ]],
  ['finance:location', 'weekend', [
    ['finance', 'My weekend had excellent pacing.', 'doze'],
    ['location', 'Two days?', 'look'],
    ['finance', 'Brief introduction. Abrupt ending.', 'chuckle'],
    ['location', 'Poor route design.', 'chuckle']
  ]],
  ['preference:verification', 'nostalgia', [
    ['preference', 'I found an old postcard of Lake Tekapo.', 'read'],
    ['verification', 'What was written on the back?', 'look'],
    ['preference', '“Wish you were here.” A tiny sentence with a lot of room.', 'look'],
    ['verification', 'Concise. Surprisingly persuasive.', 'chuckle']
  ]],
  ['market:property', 'travel', [
    ['market', 'Rotorua postcards or mountain postcards? Help me choose.', 'compare'],
    ['property', 'One of each. Then sit still long enough to write them.', 'read'],
    ['market', 'An ambitious stationery adventure!', 'celebrate']
  ]],
  ['finance:preference', 'weekend', [
    ['preference', 'Beach after work? I could pack my togs.', 'wave'],
    ['finance', 'Yeah, nah. My ambition is indoors.', 'doze'],
    ['preference', 'Sofa expedition?', 'chuckle'],
    ['finance', 'Finally. A sensible itinerary.', 'chuckle']
  ]],
  ['finance:property:verification', 'snore', [
    ['property', 'Quiet. Penny is running a savings exercise.', 'whisper'],
    ['verification', 'What is she saving?', 'whisper'],
    ['finance', 'Energy. Very aggressively.', 'snore']
  ], {finance: 'snore', property: 'whisper', verification: 'look'}],
  ['market:finance:property:location:preference:verification', 'lunch', [
    ['preference', 'Team lunch. No spreadsheet.', 'wave'],
    ['finance', 'A tiny spreadsheet.', 'read'],
    ['verification', 'Define tiny.', 'look'],
    ['property', 'Everyone up. I am confiscating the mouse.', 'chuckle']
  ], {market: 'celebrate', finance: 'doze', property: 'look', location: 'plan', preference: 'wave', verification: 'look'}],
  ['property:verification', 'desk', [
    ['property', 'Printer says “processing”.', 'look'],
    ['verification', 'It has said that for ten minutes.', 'read'],
    ['property', 'Excellent boundaries.', 'chuckle'],
    ['verification', 'I am taking notes.', 'read']
  ]],
  ['market:finance', 'snacks', [
    ['market', 'Quick dairy run. Any requests?', 'wave'],
    ['finance', 'Something that requires no preparation.', 'doze'],
    ['market', 'A biscuit with a very short instruction manual.', 'snack']
  ]],
  ['property:location', 'weather', [
    ['location', 'A walk if the weather behaves?', 'plan'],
    ['property', 'And if it does not?', 'look'],
    ['location', 'An equally scenic walk to the kettle.', 'coffee']
  ]],
  ['finance:property', 'snacks', [
    ['property', 'You have been guarding that last biscuit.', 'look'],
    ['finance', 'Long-term savings.', 'snack'],
    ['property', 'Would you like half of mine?', 'snack'],
    ['finance', 'An unexpectedly generous merger.', 'chuckle']
  ]],
  ['finance:property', 'movie', [
    ['finance', 'A film tonight, if it has a comfortable middle.', 'doze'],
    ['property', 'You mean a comfortable seat.', 'look'],
    ['finance', 'Both. I am considering the full package.', 'chuckle']
  ]],
  ['market:location:preference', 'riddle', [
    ['market', 'What can travel the world without leaving its corner?', 'look'],
    ['location', 'A rather ambitious postage stamp.', 'plan'],
    ['preference', 'I was hoping the answer was our sofa.', 'chuckle']
  ]],
  ['finance:location:verification', 'pay', [
    ['finance', 'I would like to be paid in extra Sundays.', 'doze'],
    ['location', 'That would complicate the calendar.', 'plan'],
    ['verification', 'The proposal has excellent emotional support.', 'read'],
    ['finance', 'Please put that in the minutes.', 'chuckle']
  ]],
  ['market:property:preference', 'gossip', [
    ['market', 'The stapler and the hole punch are not speaking.', 'whisper'],
    ['preference', 'Should we give them a little space?', 'look'],
    ['property', 'Separate drawers. Works every time.', 'chuckle']
  ]]
];

function makeScene(key, topic, turns, poses = {}) {
  const participants = Object.freeze([...new Set(key.split(':'))]);
  return Object.freeze({id: `office-${key.replaceAll(':', '-')}-${topic}`, key, topic, participants,
    turns: Object.freeze(turns.map(([roleId, text, action = 'talk']) => Object.freeze({roleId, text, action}))),
    prelude: Object.freeze(participants.map(roleId => Object.freeze({roleId,
      action: poses[roleId] ?? (topic === 'coffee' ? 'coffee' : roleId === 'finance' && ['rest', 'teasing'].includes(topic) ? 'doze' : 'look')})))
  });
}
const BANK = Object.freeze([
  ...PAIR_LINES.flatMap(([left, right, scenes]) => scenes.map(([topic, first, question, answer]) => {
    const firstId = first === 1 ? right : left, secondId = first === 1 ? left : right;
    return makeScene(`${left}:${right}`, topic, [
      [firstId, question, topic === 'coffee' ? 'coffee' : 'talk'],
      [secondId, answer, topic === 'rest' && secondId === 'finance' ? 'doze' : 'talk']
    ]);
  })),
  ...EXTRA_SCENES.map(args => makeScene(...args))
]);

export const OFFICE_PEERS = Object.freeze({market: 'verification', verification: 'market',
  finance: 'property', property: 'finance', location: 'preference', preference: 'location'});
const PRIMARY_PAIRS = Object.freeze(['market:verification', 'finance:property', 'location:preference']);
const CROSS_PAIRS = Object.freeze([...new Set(BANK.map(pair => pair.key))].filter(key => !PRIMARY_PAIRS.includes(key)));
const pushRecent = (list, item, limit) => {list.push(item); if (list.length > limit) list.shift();};

/** Pure local Q/A selection. The caller owns clocks, interruption and rendering.
 * Context is deliberately unread: no draft, source, identity or business data
 * enters the bank. The injected random function is the only external dependency.
 * reset() clears selection history; it does not rewind a caller-owned RNG.
 */
export function createDialogueDeck({random = Math.random} = {}) {
  if (typeof random !== 'function') throw new TypeError('random must be a function.');
  const recentIds = [], recentTopics = [], recentPairings = [];
  const sceneRemaining = new Map();
  let primaryRemaining = [], crossRemaining = [], count = 0;
  function pick(items) {
    const value = random();
    const unit = Number.isFinite(value) ? Math.min(1 - Number.EPSILON, Math.max(0, value)) : 0;
    return items[Math.floor(unit * items.length)];
  }
  function nextPair(context = {}) {
    // Three familiar relationships, then one cross-pair. Every primary round
    // includes all six colleagues; the RNG chooses their order and scene.
    let key;
    if (count++ % 4 === 3) {
      if (!crossRemaining.length) crossRemaining = [...CROSS_PAIRS];
      const eligible = crossRemaining.filter(value => !recentPairings.includes(value));
      key = pick(eligible.length ? eligible : crossRemaining);
      crossRemaining = crossRemaining.filter(value => value !== key);
    }
    else {
      if (!primaryRemaining.length) primaryRemaining = [...PRIMARY_PAIRS];
      key = pick(primaryRemaining.filter(value => value !== recentPairings.at(-1)));
      primaryRemaining = primaryRemaining.filter(value => value !== key);
    }
    const pairScenes = BANK.filter(pair => pair.key === key);
    if (!sceneRemaining.get(key)?.length) sceneRemaining.set(key, pairScenes.map(scene => scene.id));
    const remaining = pairScenes.filter(scene => sceneRemaining.get(key).includes(scene.id));
    let eligible = remaining.filter(pair => !recentIds.includes(pair.id) && !recentTopics.includes(pair.topic));
    if (!eligible.length) eligible = remaining.filter(pair => pair.id !== recentIds.at(-1) && pair.topic !== recentTopics.at(-1));
    const chosen = pick(eligible.length ? eligible : remaining);
    sceneRemaining.set(key, sceneRemaining.get(key).filter(id => id !== chosen.id));
    pushRecent(recentIds, chosen.id, 8);
    pushRecent(recentTopics, chosen.topic, 2);
    pushRecent(recentPairings, chosen.key, 3);
    // Always return new objects: callers cannot corrupt future dialogue.
    return {id: chosen.id, key: chosen.key, topic: chosen.topic, turns: chosen.turns.map(turn => ({...turn})),
      participants: [...chosen.participants], prelude: chosen.prelude.map(turn => ({...turn}))};
  }
  function reset() {
    recentIds.length = recentTopics.length = recentPairings.length = 0;
    primaryRemaining = []; crossRemaining = []; sceneRemaining.clear(); count = 0;
  }
  return {nextPair, reset};
}
