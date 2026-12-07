-- Seeds the owner's 2027 plan the moment the invited owner account is created.
create or replace function public.seed_owner_data(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  g1 uuid; g2 uuid; g3 uuid; g4 uuid; g5 uuid; g6 uuid; g7 uuid; g8 uuid; g9 uuid; g10 uuid;
  b_lp uuid; b_ln uuid; b_path uuid; b_wifi uuid;
  m uuid;
  r record;
begin
  if exists (select 1 from goals where owner_id = uid) then return; end if;

  -- ===== Goals =====
  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, measure_unit, target_value, baseline_value, current_value, progress_mode, status, sort_order)
  values (uid,'G1','Complete my PhD programme','Complete all outstanding academic requirements, follow up examination and administrative processes, and work towards graduation in the first half of 2027, subject to UDS requirements and timelines. Record all communications, outstanding requirements and milestones.','academic_professional','critical','2027-01-01','2027-06-30',null,null,null,null,'milestones','in_progress',1) returning id into g1;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, measure_unit, target_value, baseline_value, current_value, progress_mode, status, sort_order)
  values (uid,'G2','Publish and strengthen my research profile','Submit at least two peer-reviewed journal manuscripts (first by April, second by September), finalise the CDC Theory manuscript by March, and participate in at least one academic conference by December 2027.','academic_professional','critical','2027-01-01','2027-12-31',null,null,null,null,'milestones','not_started',2) returning id into g2;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, progress_mode, status, sort_order)
  values (uid,'G3','Strengthen my professional position as Programmes Coordinator','Annual implementation framework, quarterly performance reviews, course allocation and moderation, supervision, accreditation, enrolment, reporting and quality assurance.','academic_professional','high','2027-01-01','2027-12-31','milestones','not_started',3) returning id into g3;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, progress_mode, status, sort_order)
  values (uid,'G4','Develop my professional portfolio','Prepare the promotion portfolio by December 2027, identify research grants, develop international collaborations, explore AI and EdTech consultancy, and record publications, workshops, presentations, leadership contributions and achievements.','academic_professional','high','2027-01-01','2027-12-31','milestones','not_started',4) returning id into g4;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, measure_unit, target_value, baseline_value, current_value, progress_mode, status, sort_order)
  values (uid,'G5','Improve my personal financial position','Reduce outstanding debt by at least 15% from the verified January 2027 opening balance, build an emergency fund of three months of essential expenditure, invest consistently where cash flow permits, avoid unnecessary borrowing, and keep personal and business finances separate.','financial','critical','2027-01-01','2027-12-31','% debt reduced vs verified Jan 2027 balance',15,0,0,'milestones','not_started',5) returning id into g5;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, progress_mode, status, sort_order)
  values (uid,'G6','Strengthen and formalise my business portfolio','Appropriate registration and restructuring by 30 June 2027 where practicable, separate records and accounts, daily sales and expense records, monthly P&L and cash-flow reports, employee records and incentives, quarterly reviews, profitability before expansion, and delegation.','business','high','2027-01-01','2027-12-31','milestones','not_started',6) returning id into g6;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, progress_mode, status, sort_order)
  values (uid,'G7','Maintain responsible family commitments and plan the transition carefully','Private. Maintain financial responsibilities, keep accurate records of family support, and prioritise the children''s welfare, stability, healthcare and education. All legal matters are subject to professional legal advice.','family','critical','2027-01-01','2027-12-31','milestones','not_started',7) returning id into g7;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, measure_unit, target_value, baseline_value, current_value, progress_mode, status, sort_order)
  values (uid,'G8','Improve physical health and personal well-being','Exercise at least three times weekly (12+ sessions a month), regular check-ups, monitor sleep, improve hydration and eating habits, and record wellness activities.','health_development','high','2027-01-01','2027-12-31','exercise sessions',144,0,0,'measure','not_started',8) returning id into g8;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, measure_unit, target_value, baseline_value, current_value, progress_mode, status, sort_order)
  values (uid,'G9','Develop my intellectual and personal capacity','Read at least six non-academic books, complete at least two professional or personal development courses, explore AI, technology, entrepreneurship and leadership, and record learning notes and practical applications.','health_development','medium','2027-01-01','2027-12-31','books + courses completed',8,0,0,'measure','not_started',9) returning id into g9;

  insert into goals(owner_id, code, title, description, life_area, priority, start_date, target_date, progress_mode, status, sort_order)
  values (uid,'G10','Improve personal execution and discipline','Weekly planning every Sunday, three priorities each week, Friday finance review, Monday business review, monthly performance review and quarterly strategic review. Execution over excessive planning.','health_development','high','2027-01-01','2027-12-31','milestones','not_started',10) returning id into g10;

  -- ===== Milestones =====
  insert into milestones(owner_id, goal_id, title, due_date, show_on_calendar, sort_order) values
   (uid,g1,'Follow-up on examination','2027-01-31',false,1),
   (uid,g1,'Corrections, if required','2027-03-15',false,2),
   (uid,g1,'Final administrative requirements','2027-04-15',false,3),
   (uid,g1,'Library and institutional clearance','2027-05-15',false,4),
   (uid,g1,'Graduation preparation','2027-06-30',false,5),
   (uid,g2,'CDC manuscript finalisation','2027-03-31',true,1),
   (uid,g2,'First research paper submission','2027-04-30',true,2),
   (uid,g2,'Second research paper submission','2027-09-30',true,3),
   (uid,g2,'Conference participation','2027-12-31',true,4),
   (uid,g3,'Departmental implementation framework','2027-01-31',true,1),
   (uid,g3,'Q1 departmental performance review','2027-03-31',false,2),
   (uid,g3,'Q2 departmental performance review','2027-06-30',false,3),
   (uid,g3,'Q3 departmental performance review','2027-09-30',false,4),
   (uid,g3,'Q4 departmental performance review','2027-12-15',false,5),
   (uid,g4,'Identify at least one research grant to apply for','2027-06-30',false,1),
   (uid,g4,'Promotion portfolio completion','2027-12-31',true,2),
   (uid,g5,'Financial opening-balance review','2027-01-15',true,1),
   (uid,g5,'Emergency fund at one month of essential expenditure','2027-06-30',false,2),
   (uid,g5,'Debt reduced by 7.5% from verified opening balance','2027-06-30',false,3),
   (uid,g5,'Emergency fund at three months of essential expenditure','2027-12-31',false,4),
   (uid,g5,'Debt reduced by 15% from verified opening balance','2027-12-31',false,5),
   (uid,g6,'Separate bank/mobile money accounts for each business','2027-02-28',false,1),
   (uid,g6,'Business restructuring target','2027-06-30',true,2),
   (uid,g6,'Q1 business performance review','2027-03-31',false,3),
   (uid,g6,'Q2 business performance review','2027-06-30',false,4),
   (uid,g6,'Q3 business performance review','2027-09-30',false,5),
   (uid,g6,'Q4 business performance review','2027-12-15',false,6);
  insert into milestones(owner_id, goal_id, title, due_date, show_on_calendar, is_private, sort_order) values
   (uid,g7,'Accommodation target','2027-01-31',true,true,1),
   (uid,g7,'Initial legal consultation','2027-06-30',false,true,2),
   (uid,g7,'Divorce process initiation target (subject to legal advice)','2027-08-31',true,true,3);
  insert into milestones(owner_id, goal_id, title, due_date, sort_order)
  select uid, g10, 'Quarterly strategic review Q' || q, (date '2027-01-01' + make_interval(months => q*3) - interval '1 day')::date, q
  from generate_series(1,4) q;

  -- Calendar entries for flagged milestones (editable, not rigid)
  insert into calendar_events(owner_id, title, category, starts_at, all_day, milestone_id, goal_id, is_private, source, external_id)
  select uid, mi.title,
         case g.life_area when 'academic_professional' then 'academic' when 'financial' then 'finance'
              when 'business' then 'business' when 'family' then 'family' else 'health' end,
         mi.due_date::timestamptz, true, mi.id, mi.goal_id, mi.is_private, 'milestone', mi.id::text
  from milestones mi join goals g on g.id = mi.goal_id
  where mi.owner_id = uid and mi.show_on_calendar;

  -- ===== Research pipeline =====
  insert into research_outputs(owner_id, goal_id, title, stage, target_submission_date) values
   (uid,g2,'Contextual Digital Constructivism (CDC) Theory manuscript','drafting','2027-03-31'),
   (uid,g2,'Research manuscript 1','idea','2027-04-30'),
   (uid,g2,'Research manuscript 2','idea','2027-09-30');

  -- ===== Projects =====
  insert into projects(owner_id, goal_id, name, category, start_date, end_date, status) values
   (uid,g1,'PhD completion','academic_professional','2027-01-01','2027-06-30','in_progress'),
   (uid,g2,'CDC manuscript development','academic_professional','2027-01-01','2027-03-31','in_progress'),
   (uid,g4,'Professional promotion portfolio','academic_professional','2027-01-01','2027-12-31','not_started');
  insert into projects(owner_id, goal_id, name, category, start_date, end_date, status, is_private)
   values (uid,g7,'Family accommodation arrangements','family','2027-01-01','2027-01-31','not_started',true);

  -- ===== Businesses =====
  insert into businesses(owner_id,name,short_code,description,ownership_type,ownership_pct,revenue_streams,color) values
   (uid,'LeoPrints','LP','My printing business.','sole',100,'{printing,photocopying,project_services,product_sales,other}','#f97316') returning id into b_lp;
  insert into businesses(owner_id,name,short_code,description,ownership_type,ownership_pct,revenue_streams,color) values
   (uid,'LeoNet Technologies','LN','My individually owned technology and internet services business.','sole',100,'{internet_subscriptions,hotspot,network_equipment,maintenance,installations,other}','#0ea5e9') returning id into b_ln;
  insert into businesses(owner_id,name,short_code,description,ownership_type,ownership_pct,revenue_streams,color) values
   (uid,'PATH Group Limited','PATH','Jointly owned company. Company totals are recorded separately from my 28.1% share and distributions.','joint',28.1,'{company_revenue,other}','#8b5cf6') returning id into b_path;
  insert into businesses(owner_id,name,short_code,description,ownership_type,ownership_pct,revenue_streams,color) values
   (uid,'WiFi Router 2','WR2','My separate, individually owned ISP/WiFi operation.','sole',100,'{internet_subscriptions,hotspot,network_equipment,maintenance,installations,other}','#14b8a6') returning id into b_wifi;

  insert into projects(owner_id, goal_id, business_id, name, category, start_date, end_date, status) values
   (uid,g6,b_ln,'LeoNet restructuring','business','2027-01-01','2027-06-30','not_started'),
   (uid,g6,b_lp,'LeoPrints operational improvement','business','2027-01-01','2027-12-31','not_started');

  -- ===== Finance =====
  insert into fin_reference_figures(owner_id,label,amount,period,note) values
   (uid,'Average monthly income',15829,'Aug 2026','Historical reference only. Revalidate in January 2027.'),
   (uid,'Average monthly expenditure (incl. debt service and investments)',13913,'Aug 2026','Historical reference only.'),
   (uid,'Average monthly surplus',1916,'Aug 2026','Historical reference only.'),
   (uid,'Average monthly debt service',5025,'Aug 2026','Historical reference only.'),
   (uid,'Average monthly investments',1737,'Aug 2026','Historical reference only.'),
   (uid,'Historical liquid balances',12669,'Aug 2026','Historical reference only. Not an account balance.');

  insert into fin_savings_goals(owner_id,name,purpose,monthly_min,monthly_max,planned_monthly,is_emergency_fund,is_private) values
   (uid,'Emergency fund','Three months of essential expenditure',300,500,400,true,false),
   (uid,'Family and transition fund','Family and marital transition',300,500,400,false,true),
   (uid,'Children''s fund','Children''s needs and education',300,500,400,false,false),
   (uid,'Long-term investments','Long-term wealth creation',500,1000,750,false,false);

  for r in select * from (values
     ('Salary','income',false),('Consultancy','income',false),('Business transfer to me','income',false),('Other income','income',false),
     ('Rent & accommodation','expense',true),('Food & groceries','expense',true),('Utilities','expense',true),('Transport & fuel','expense',true),
     ('Airtime & data','expense',true),('Children - school','expense',true),('Children - health','expense',true),('Household support','expense',true),
     ('Healthcare','expense',true),('Clothing & essentials','expense',false),('Professional & academic','expense',false),
     ('Personal & leisure','expense',false),('Gifts & donations','expense',false),('Other expenses','expense',false),
     ('Loan repayment','debt_service',true),('Savings contribution','savings',false),('Investment contribution','investment',false)
  ) as t(n,k,e) loop
    insert into fin_categories(owner_id,name,kind,is_essential) values (uid,r.n,r.k,r.e);
  end loop;

  -- ===== Habits =====
  insert into habits(owner_id,goal_id,name,kind,unit,target_per_period,period) values
   (uid,g8,'Exercise session','boolean',null,3,'week'),
   (uid,g8,'Sleep','duration','hours',7,'day'),
   (uid,g8,'Water','quantity','litres',2,'day'),
   (uid,g9,'Reading (non-academic)','duration','minutes',20,'day'),
   (uid,g10,'Morning planning','boolean',null,1,'day'),
   (uid,g10,'Evening review','boolean',null,1,'day');

  -- ===== Recurring reviews and notifications (cron in Africa/Accra = UTC) =====
  insert into notification_schedules(owner_id,key,name,description,schedule,channels) values
   (uid,'daily_briefing','Daily briefing','Today''s priorities, appointments, deadlines, overdue tasks, habits, finance, business and family reminders.','0 6 * * *','{push,email}'),
   (uid,'evening_review','Evening review','Prompt to review the day.','30 20 * * *','{push}'),
   (uid,'business_review','Weekly business review','Monday business review.','0 20 * * 1','{push,email}'),
   (uid,'finance_review','Weekly personal finance review','Friday personal finance review.','0 19 * * 5','{push,email}'),
   (uid,'weekly_planning','Weekly planning','Sunday planning: choose three priorities for the week.','0 18 * * 0','{push,email}'),
   (uid,'monthly_review','Monthly performance review','Last day of each month.','0 18 $ * *','{push,email}'),
   (uid,'quarterly_review','Quarterly strategic review','Last day of March, June, September and December.','0 17 $ 3,6,9,12 *','{push,email}');
  insert into deadline_alert_settings(owner_id) values (uid);
  insert into integration_status(owner_id,integration,configured,detail) values
   (uid,'email_provider',false,'Not connected: add an email provider API key (e.g. Resend) to enable email.'),
   (uid,'web_push',false,'Not connected: VAPID keys and the push sender are set up in Phase 5.'),
   (uid,'google_calendar',false,'Not connected.'),
   (uid,'scheduler',false,'Not configured: scheduled jobs are set up in Phase 5.');
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

revoke execute on function public.seed_owner_data(uuid) from public, anon, authenticated;
