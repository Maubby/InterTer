-- ============================================================
-- INTERTER — Noël 2026
--   1. Quête du Jour : quand il ne reste plus 5 défis jamais servis,
--      elle ressert les plus anciens au lieu de s'arrêter (elle s'était
--      arrêtée le 27/11/2026 : 105 défis sur 110 déjà servis).
--   2. Tournoi de Noël : un duel de 10 défis du thème « fetes »
--      (Jehanne la Ménestrelle), à jouer à autant qu'on veut.
--   3. Les défis de Noël (supabase/seed/game_items_noel.json).
-- À coller dans Supabase : SQL Editor → New query → Run.
-- ============================================================

-- ---------- 1. Quête du Jour : jamais servis d'abord, puis les plus anciens ----------
create or replace function public.compose_daily_challenge()
returns public.daily_challenges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_ids uuid[];
  v_challenge public.daily_challenges;
begin
  select * into v_challenge from public.daily_challenges
    where challenge_date = v_today;
  if found then
    return v_challenge;
  end if;

  with tirage as (
    select id from public.game_items
    where is_active = true
    order by last_served_date nulls first, random()
    limit 5
  )
  select array_agg(id) into v_ids from tirage;

  if v_ids is null or array_length(v_ids, 1) < 5 then
    raise exception 'Banque insuffisante : moins de 5 défis actifs';
  end if;

  update public.game_items
  set last_served_date = v_today
  where id = any (v_ids);

  insert into public.daily_challenges (challenge_date, game_type, item_ids, is_published)
  values (v_today, 'mixte', v_ids, true)
  returning * into v_challenge;

  return v_challenge;
end;
$$;

-- ---------- 2. Tournoi : un duel à thème ----------
alter table public.duels add column if not exists theme text;

-- create_duel() garde son comportement ; create_duel('fetes') tire
-- 10 défis du thème. challenge_friend appelle create_duel() : inchangé.
drop function if exists public.create_duel();
create or replace function public.create_duel(p_theme text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user   uuid := auth.uid();
  v_items  uuid[];
  v_code   text;
  v_alpha  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sans 0/O ni 1/I
begin
  if v_user is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and city_id is not null) then
    raise exception 'Choisis d''abord ta ville pour lancer un duel !';
  end if;
  if (select count(*) from public.duels
        where created_by = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Tu as lancé beaucoup de duels aujourd''hui — reviens demain !';
  end if;

  if p_theme is not null then
    -- Tournoi : 10 défis du thème, tous formats
    select array_agg(id) into v_items from (
      select id from public.game_items
        where is_active and theme = p_theme
        order by random()
        limit 10
    ) tirage;
    if coalesce(array_length(v_items, 1), 0) < 10 then
      raise exception 'Pas assez de défis pour ce tournoi';
    end if;
  else
    -- Duel : une question par thème, puis 5 thèmes au hasard
    select array_agg(id) into v_items from (
      select id from (
        select distinct on (coalesce(theme, game_type)) id
          from public.game_items
          where is_active and department_code is null
            and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates')
          order by coalesce(theme, game_type), random()
      ) un_par_theme
      order by random()
      limit 5
    ) tirage;
    if coalesce(array_length(v_items, 1), 0) < 5 then
      select array_agg(id) into v_items from (
        select id from public.game_items
          where is_active and department_code is null
            and game_type in ('qcm', 'true_false', 'riddle', 'intruder', 'order_dates')
          order by random()
          limit 5
      ) tirage;
    end if;
    if coalesce(array_length(v_items, 1), 0) < 5 then
      raise exception 'Pas assez de questions pour un duel';
    end if;
  end if;

  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    begin
      insert into public.duels (code, created_by, item_ids, theme)
        values (v_code, v_user, v_items, p_theme);
      exit;
    exception when unique_violation then
      -- code déjà pris : on en tire un autre
    end;
  end loop;

  return v_code;
end;
$$;

-- get_duel : comme la 0013, plus le thème (pour afficher « Tournoi de Noël »)
create or replace function public.get_duel(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_duel     public.duels;
  v_createur text;
  v_mon_jeu  public.duel_plays;
  v_a_joue   boolean := false;
  v_items    jsonb;
  v_joueurs  jsonb;
begin
  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then
    return null;
  end if;
  select pseudo into v_createur from public.profiles where id = v_duel.created_by;

  if v_user is not null then
    select * into v_mon_jeu from public.duel_plays
      where duel_id = v_duel.id and user_id = v_user;
    v_a_joue := found;
  end if;

  if v_user is not null and not v_a_joue then
    select jsonb_agg(
             jsonb_build_object(
               'id', g.id,
               'game_type', g.game_type,
               'theme', g.theme,
               'payload', g.payload - 'answer' - 'answers' - 'correct_order'
                                    - 'intruder' - 'solution' - 'accepted_answers'
             )
             order by array_position(v_duel.item_ids, g.id))
      into v_items
      from public.game_items g
      where g.id = any (v_duel.item_ids);
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'pseudo', p.pseudo,
             'ville', c.name,
             'score', case when v_a_joue then dp.score end,
             'correct_count', case when v_a_joue then dp.correct_count end,
             'moi', dp.user_id = v_user,
             'createur', dp.user_id = v_duel.created_by
           )
           order by dp.score desc, dp.played_at), '[]'::jsonb)
    into v_joueurs
    from public.duel_plays dp
    join public.profiles p on p.id = dp.user_id
    left join public.cities c on c.id = p.city_id
    where dp.duel_id = v_duel.id;

  return jsonb_build_object(
    'code', v_duel.code,
    'theme', v_duel.theme,
    'createur', v_createur,
    'je_suis_createur', v_duel.created_by = v_user,
    'expire_le', v_duel.expires_at,
    'expire', v_duel.expires_at < now(),
    'a_joue', v_a_joue,
    'mon_score', v_mon_jeu.score,
    'total', coalesce(array_length(v_duel.item_ids, 1), 0) * 10,
    'items', v_items,
    'joueurs', v_joueurs
  );
end;
$$;

grant execute on function public.create_duel(text) to authenticated;
grant execute on function public.get_duel(text) to anon, authenticated;

-- ---------- 3. Les défis de Noël ----------
-- Une seule fois : relancer ce fichier ne crée pas de doublons
insert into public.game_items (game_type, theme, difficulty, payload)
select * from (values
  ('qcm','fetes',1,'{"question":"Dans quelle région sert-on les « 13 desserts » le soir de Noël ?","choices":["Alsace","Provence","Bretagne","Auvergne"],"answer":1,"explanation":"En Provence, treize desserts attendent sur la table après le gros souper du 24 décembre : un pour le Christ et un pour chacun des douze apôtres."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Comment s''appelle le repas provençal du 24 décembre au soir ?","choices":["Le gros souper","Le grand festin","La veillée rouge","Le repas des bergers"],"answer":0,"explanation":"Le gros souper est pourtant un repas « maigre » : sept plats sans viande, souvent en souvenir des sept douleurs de la Vierge."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Les « bredele » sont de petits gâteaux de Noël de quelle région ?","choices":["Lorraine","Normandie","Alsace","Savoie"],"answer":2,"explanation":"Cannelle, anis, amandes : chaque famille alsacienne a ses recettes de bredele, préparées tout le mois de l''Avent."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Qui accompagne saint Nicolas pour gronder les enfants pas sages ?","choices":["Le Croque-mitaine","Le Père Fouettard","Le marchand de sable","Le Grand Méchant Loup"],"answer":1,"explanation":"Le 6 décembre, en Lorraine et dans le Nord, saint Nicolas distribue friandises et mandarines ; le Père Fouettard, tout de noir vêtu, garde les verges pour les autres."}'::jsonb),
  ('qcm','fetes',1,'{"question":"De quelle région les santons sont-ils la tradition ?","choices":["Provence","Bourgogne","Corse","Picardie"],"answer":0,"explanation":"« Santoun » veut dire « petit saint » en provençal. Les crèches provençales mêlent à la Nativité le boulanger, le meunier, la poissonnière…"}'::jsonb),
  ('qcm','fetes',1,'{"question":"Quelle ville est réputée pour son pain d''épices ?","choices":["Brest","Dijon","Nantes","Pau"],"answer":1,"explanation":"Dijon fabrique son pain d''épices au miel depuis des siècles : la maison Mulot & Petitjean y est installée depuis 1796."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Quelle ville est surnommée la capitale du marron glacé ?","choices":["Privas","Agen","Cavaillon","Grasse"],"answer":0,"explanation":"Privas, en Ardèche, confit les châtaignes de ses montagnes : le marron glacé y est roi à chaque fin d''année."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Dans quelle ville La Poste répond-elle aux lettres adressées au Père Noël ?","choices":["Rovaniemi","Libourne","Strasbourg","Lourdes"],"answer":1,"explanation":"Depuis 1967, le secrétariat du Père Noël est installé à Libourne, en Gironde : il répond à plus d''un million de lettres chaque année."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Dans quelle ville sont nées les papillotes, ces chocolats emballés avec un petit message ?","choices":["Lyon","Bayonne","Lille","Tours"],"answer":0,"explanation":"Selon la légende, un confiseur lyonnais, Papillot, glissait des mots doux autour des bonbons. Les papillotes sont toujours une spécialité de Lyon."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Que représentent les « quatre mendiants » des 13 desserts ?","choices":["Les quatre saisons","Quatre ordres de moines","Les quatre évangélistes","Les quatre vents"],"answer":1,"explanation":"Figues, raisins secs, amandes et noisettes rappellent la couleur des robes des franciscains, dominicains, carmes et augustins."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Le 4 décembre, pour la Sainte-Barbe, les Provençaux sèment dans des coupelles…","choices":["Du blé","Des haricots","Du riz","Des lentilles rouges"],"answer":0,"explanation":"Si le blé de la Sainte-Barbe pousse vert et dru à Noël, la récolte sera bonne : « Quand lou blad vèn bèn, tout vèn bèn »."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Comment s''appelle la bûche que l''on allume en Provence la veille de Noël ?","choices":["Le cacho-fiò","Le santibelli","La pompe","Le calendau"],"answer":0,"explanation":"Le plus vieux et le plus jeune de la maison portent une bûche d''arbre fruitier, l''arrosent de vin cuit et l''allument : c''est le cacho-fiò."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Quelle région française est la première productrice de sapins de Noël ?","choices":["Le Morvan","La Camargue","La Beauce","Le Médoc"],"answer":0,"explanation":"Dans le Morvan, en Bourgogne, des milliers d''hectares de sapins sont coupés chaque hiver pour les salons de toute la France."}'::jsonb),
  ('qcm','fetes',2,'{"question":"En Alsace, qui apporte les cadeaux vêtue de blanc, une couronne de bougies sur la tête ?","choices":["La fée Mélusine","Le Christkindel","Dame Holle","La Befana"],"answer":1,"explanation":"Le Christkindel, « l''enfant Jésus », est une jeune fille en blanc. Elle est souvent suivie de Hans Trapp, le croquemitaine alsacien."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Le mot « réveillon » vient du verbe…","choices":["Rêver","Réveiller","Revenir","Révéler"],"answer":1,"explanation":"On veillait tard, jusqu''à la messe de minuit, puis on se « réveillait » autour d''un repas : le réveillon."}'::jsonb),
  ('qcm','fetes',2,'{"question":"Pour les Glorieuses, grand concours de décembre, on présente des volailles de…","choices":["Bresse","Loué","Challans","Houdan"],"answer":0,"explanation":"Chapons et poulardes de Bresse, cousus dans leur toile, concourent chaque décembre à Bourg-en-Bresse, Louhans, Montrevel et Pont-de-Vaux."}'::jsonb),
  ('qcm','fetes',1,'{"question":"Le 8 décembre, quelle ville pose des lumignons sur ses fenêtres ?","choices":["Lyon","Rouen","Reims","Nantes"],"answer":0,"explanation":"Depuis le 8 décembre 1852, les Lyonnais remercient la Vierge en illuminant leurs fenêtres : c''est l''origine de la Fête des Lumières."}'::jsonb),
  ('true_false','fetes',1,'{"statement":"Le marché de Noël de Strasbourg est le plus ancien de France.","answer":true,"explanation":"Le « Christkindelsmärik » de Strasbourg existe depuis 1570 : plus de quatre siècles et demi de vin chaud !"}'::jsonb),
  ('true_false','fetes',2,'{"statement":"La plus ancienne mention écrite d''un sapin de Noël se trouve en Alsace.","answer":true,"explanation":"Un registre de Sélestat de 1521 paie des gardes pour surveiller les sapins de la forêt avant Noël. On le voit encore à la Bibliothèque humaniste."}'::jsonb),
  ('true_false','fetes',1,'{"statement":"En Provence, on ne coupe pas la pompe à l''huile au couteau : on la rompt à la main.","answer":true,"explanation":"Comme le Christ rompit le pain, on brise la pompe à l''huile à la main. La couper porterait malheur… et ruinerait l''année !"}'::jsonb),
  ('true_false','fetes',1,'{"statement":"Les papillotes sont une invention marseillaise.","answer":false,"explanation":"Elles sont lyonnaises ! Marseille, elle, est la ville des santons et de la plus vieille foire aux santons, depuis 1803."}'::jsonb),
  ('true_false','fetes',2,'{"statement":"Selon la tradition, on dresse trois nappes pour le gros souper provençal.","answer":true,"explanation":"Trois nappes, trois bougies et trois coupelles de blé de la Sainte-Barbe : le chiffre trois rappelle la Trinité."}'::jsonb),
  ('true_false','fetes',1,'{"statement":"En France, on s''embrasse sous le gui pour le Nouvel An.","answer":true,"explanation":"« Au gui l''an neuf ! » : la plante sacrée des druides porte bonheur à ceux qui s''embrassent dessous au premier de l''an."}'::jsonb),
  ('true_false','fetes',2,'{"statement":"Dans le Sud, la galette des rois est une galette feuilletée à la frangipane.","answer":false,"explanation":"Dans le Sud, on mange plutôt une couronne briochée parfumée à la fleur d''oranger et couverte de fruits confits : le gâteau des rois."}'::jsonb),
  ('true_false','fetes',2,'{"statement":"Selon la légende, les boules de Noël en verre sont nées en Moselle, une année sans pommes.","answer":true,"explanation":"En 1858, la sécheresse priva les sapins de leurs pommes décoratives : les verriers de Meisenthal auraient soufflé des boules pour les remplacer."}'::jsonb),
  ('true_false','fetes',1,'{"statement":"Saint Nicolas est le saint patron de la Lorraine.","answer":true,"explanation":"Chaque début décembre, Nancy et Saint-Nicolas-de-Port, où une relique du saint est vénérée, le fêtent en grand défilé."}'::jsonb),
  ('riddle','fetes',1,'{"riddle":"Petit personnage d''argile peint, je peuple les crèches de Provence avec le boulanger et le berger. Qui suis-je ?","hints":["Mon nom veut dire « petit saint »","On me vend dans des foires, à Marseille et à Aubagne"],"answer":"santon","accepted_answers":["santons","un santon","les santons"],"explanation":"Les santons sont nés après la Révolution, quand les crèches d''église étaient interdites : chaque famille fit la sienne à la maison."}'::jsonb),
  ('riddle','fetes',2,'{"riddle":"Brioche en forme de petit bonhomme, je suis mangé en Alsace le jour de la Saint-Nicolas. Qui suis-je ?","hints":["Mon nom alsacien veut dire « petit homme »","Ça commence par « Man »"],"answer":"mannele","accepted_answers":["manele","mannala","manala","männele","männala"],"explanation":"Le mannele, ou manala, se trempe dans un chocolat chaud le 6 décembre. Ses raisins secs lui font des yeux et des boutons."}'::jsonb),
  ('riddle','fetes',1,'{"riddle":"🕯️🪟💡 Le 8 décembre, mes habitants posent des bougies sur leurs fenêtres. Quelle ville suis-je ?","hints":["Entre Rhône et Saône","On m''appelle la capitale des Gaules"],"answer":"Lyon","explanation":"La Fête des Lumières attire chaque année des millions de visiteurs, mais les lumignons aux fenêtres restent la tradition des Lyonnais."}'::jsonb),
  ('riddle','fetes',2,'{"riddle":"🍯⚪⚫ Je suis blanc ou noir, au miel et aux amandes, et je fais partie des 13 desserts. Ma capitale est Montélimar. Qui suis-je ?","hints":["Je colle un peu aux dents","Ça commence par N"],"answer":"nougat","accepted_answers":["le nougat","nougats"],"explanation":"Le nougat blanc représente le bien, le noir (au miel cuit) le mal : on les sert tous les deux parmi les 13 desserts."}'::jsonb),
  ('riddle','fetes',2,'{"riddle":"🎄🎁📜 On m''écrit chaque année par millions, et mon courrier arrive à Libourne. Qui suis-je ?","hints":["Il a une barbe blanche","Il passe par la cheminée"],"answer":"Père Noël","accepted_answers":["le père noël","pere noel","papa noël","papa noel"],"explanation":"Depuis 1962, La Poste répond à chaque enfant qui écrit au Père Noël, même sans timbre : il suffit d''écrire « Père Noël » sur l''enveloppe."}'::jsonb),
  ('intruder','fetes',1,'{"items":["Nougat noir","Pompe à l''huile","Mendiants","Bûche glacée"],"intruder":3,"explanation":"La bûche glacée est bien plus récente : les vrais 13 desserts provençaux sont nougats, pompe à l''huile, fruits secs, fruits frais et confiseries."}'::jsonb),
  ('intruder','fetes',1,'{"items":["Saint Nicolas","Père Fouettard","Christkindel","Marianne"],"intruder":3,"explanation":"Marianne représente la République. Les trois autres apportent cadeaux… ou punitions, aux enfants de l''Est de la France."}'::jsonb),
  ('intruder','fetes',2,'{"items":["Marrons glacés de Privas","Pain d''épices de Dijon","Papillotes de Lyon","Rillettes du Mans"],"intruder":3,"explanation":"Les rillettes du Mans sont un délice, mais pas une douceur de Noël : les trois autres finissent dans les boîtes à friandises des fêtes."}'::jsonb),
  ('order_dates','fetes',1,'{"events":["Sainte-Barbe : on sème le blé","Saint-Nicolas","Réveillon de Noël","Épiphanie : on tire les rois"],"correct_order":[0,1,2,3],"explanation":"4 décembre, 6 décembre, 24 décembre, puis le 6 janvier : un mois de fêtes, du blé qui germe jusqu''à la fève."}'::jsonb),
  ('order_dates','fetes',2,'{"events":["Premier sapin mentionné, à Sélestat","Premier marché de Noël, à Strasbourg","Première boule de verre, à Meisenthal","Secrétariat du Père Noël, à Libourne"],"correct_order":[0,1,2,3],"explanation":"Sélestat 1521, Strasbourg 1570, Meisenthal 1858, Libourne 1967 : quatre siècles et demi de traditions de Noël."}'::jsonb),
  ('carte','fetes',1,'{"cible":"ville","question":"Place sur la carte la ville du plus vieux marché de Noël de France.","ville":"Strasbourg","answer":"67482","explanation":"Strasbourg, au bord du Rhin, accueille son Christkindelsmärik depuis 1570."}'::jsonb),
  ('carte','fetes',1,'{"cible":"ville","question":"Place Lyon, la ville de la Fête des Lumières.","ville":"Lyon","answer":"69123","explanation":"Lyon, au confluent du Rhône et de la Saône, s''illumine chaque 8 décembre."}'::jsonb),
  ('carte','fetes',2,'{"cible":"ville","question":"Place Libourne, où le Père Noël reçoit son courrier.","ville":"Libourne","answer":"33243","explanation":"Libourne, près de Bordeaux et de Saint-Émilion, trie chaque année plus d''un million de lettres au Père Noël."}'::jsonb),
  ('carte','fetes',2,'{"cible":"ville","question":"Place Montélimar, la capitale du nougat.","ville":"Montélimar","answer":"26198","explanation":"Montélimar, dans la Drôme, au bord du Rhône : la porte de la Provence et de ses 13 desserts."}'::jsonb),
  ('carte','fetes',2,'{"cible":"ville","question":"Place Privas, la capitale du marron glacé.","ville":"Privas","answer":"07186","explanation":"Privas, préfecture de l''Ardèche, au pays des châtaigniers."}'::jsonb),
  ('carte','fetes',2,'{"cible":"ville","question":"Place Saint-Nicolas-de-Port, où l''on vénère saint Nicolas.","ville":"Saint-Nicolas-de-Port","answer":"54483","explanation":"À deux pas de Nancy, sa grande basilique accueille chaque décembre la procession du saint patron des Lorrains."}'::jsonb),
  ('carte','fetes',1,'{"cible":"ville","question":"Place Dijon, la ville du pain d''épices.","ville":"Dijon","answer":"21231","explanation":"Dijon, capitale des ducs de Bourgogne : moutarde l''été, pain d''épices l''hiver."}'::jsonb)
) v (game_type, theme, difficulty, payload)
where not exists (select 1 from public.game_items where theme = 'fetes');

-- Relance la Quête du Jour tout de suite (sinon : demain à minuit)
select public.compose_daily_challenge();
