-- ============================================================
-- INTERTER — Fusion des deux versions de Noël (à appliquer APRÈS 0022)
-- Ce PC avait lancé un « Tournoi de Noël » dans les duels (theme 'fetes',
-- 43 défis, create_duel(p_theme), colonne duels.theme), déjà appliqué en
-- production. L'autre PC a fait la Veillée (0021_veillee, 0022). On garde
-- la Veillée et on y verse les 19 défis du Tournoi qui ne font pas
-- doublon, dont 7 défis de carte. Rejouable, et sans effet sur une base
-- neuve pour la partie « nettoyage ».
-- ============================================================

-- 1. Le Tournoi de Noël rejoint la Veillée : plus de duel à thème
drop function if exists public.create_duel(text);
alter table public.duels drop column if exists theme;

-- 2. Les défis du Tournoi qui doublent ceux de la Veillée sortent du jeu.
--    Ils restent actifs : la Quête du Jour du 20 décembre en contient peut-être,
--    et play_daily_challenge ne compte que les défis actifs.
update public.game_items set collection = 'noel_doublon'
  where theme = 'fetes' and collection is null
    and payload in (
      $j${"question":"Dans quelle région sert-on les « 13 desserts » le soir de Noël ?","choices":["Alsace","Provence","Bretagne","Auvergne"],"answer":1,"explanation":"En Provence, treize desserts attendent sur la table après le gros souper du 24 décembre : un pour le Christ et un pour chacun des douze apôtres."}$j$::jsonb,
      $j${"question":"Comment s'appelle le repas provençal du 24 décembre au soir ?","choices":["Le gros souper","Le grand festin","La veillée rouge","Le repas des bergers"],"answer":0,"explanation":"Le gros souper est pourtant un repas « maigre » : sept plats sans viande, souvent en souvenir des sept douleurs de la Vierge."}$j$::jsonb,
      $j${"question":"Les « bredele » sont de petits gâteaux de Noël de quelle région ?","choices":["Lorraine","Normandie","Alsace","Savoie"],"answer":2,"explanation":"Cannelle, anis, amandes : chaque famille alsacienne a ses recettes de bredele, préparées tout le mois de l'Avent."}$j$::jsonb,
      $j${"question":"Qui accompagne saint Nicolas pour gronder les enfants pas sages ?","choices":["Le Croque-mitaine","Le Père Fouettard","Le marchand de sable","Le Grand Méchant Loup"],"answer":1,"explanation":"Le 6 décembre, en Lorraine et dans le Nord, saint Nicolas distribue friandises et mandarines ; le Père Fouettard, tout de noir vêtu, garde les verges pour les autres."}$j$::jsonb,
      $j${"question":"De quelle région les santons sont-ils la tradition ?","choices":["Provence","Bourgogne","Corse","Picardie"],"answer":0,"explanation":"« Santoun » veut dire « petit saint » en provençal. Les crèches provençales mêlent à la Nativité le boulanger, le meunier, la poissonnière…"}$j$::jsonb,
      $j${"question":"Quelle ville est réputée pour son pain d'épices ?","choices":["Brest","Dijon","Nantes","Pau"],"answer":1,"explanation":"Dijon fabrique son pain d'épices au miel depuis des siècles : la maison Mulot & Petitjean y est installée depuis 1796."}$j$::jsonb,
      $j${"question":"Dans quelle ville sont nées les papillotes, ces chocolats emballés avec un petit message ?","choices":["Lyon","Bayonne","Lille","Tours"],"answer":0,"explanation":"Selon la légende, un confiseur lyonnais, Papillot, glissait des mots doux autour des bonbons. Les papillotes sont toujours une spécialité de Lyon."}$j$::jsonb,
      $j${"question":"Que représentent les « quatre mendiants » des 13 desserts ?","choices":["Les quatre saisons","Quatre ordres de moines","Les quatre évangélistes","Les quatre vents"],"answer":1,"explanation":"Figues, raisins secs, amandes et noisettes rappellent la couleur des robes des franciscains, dominicains, carmes et augustins."}$j$::jsonb,
      $j${"question":"Le 4 décembre, pour la Sainte-Barbe, les Provençaux sèment dans des coupelles…","choices":["Du blé","Des haricots","Du riz","Des lentilles rouges"],"answer":0,"explanation":"Si le blé de la Sainte-Barbe pousse vert et dru à Noël, la récolte sera bonne : « Quand lou blad vèn bèn, tout vèn bèn »."}$j$::jsonb,
      $j${"question":"Comment s'appelle la bûche que l'on allume en Provence la veille de Noël ?","choices":["Le cacho-fiò","Le santibelli","La pompe","Le calendau"],"answer":0,"explanation":"Le plus vieux et le plus jeune de la maison portent une bûche d'arbre fruitier, l'arrosent de vin cuit et l'allument : c'est le cacho-fiò."}$j$::jsonb,
      $j${"question":"En Alsace, qui apporte les cadeaux vêtue de blanc, une couronne de bougies sur la tête ?","choices":["La fée Mélusine","Le Christkindel","Dame Holle","La Befana"],"answer":1,"explanation":"Le Christkindel, « l'enfant Jésus », est une jeune fille en blanc. Elle est souvent suivie de Hans Trapp, le croquemitaine alsacien."}$j$::jsonb,
      $j${"question":"Pour les Glorieuses, grand concours de décembre, on présente des volailles de…","choices":["Bresse","Loué","Challans","Houdan"],"answer":0,"explanation":"Chapons et poulardes de Bresse, cousus dans leur toile, concourent chaque décembre à Bourg-en-Bresse, Louhans, Montrevel et Pont-de-Vaux."}$j$::jsonb,
      $j${"question":"Le 8 décembre, quelle ville pose des lumignons sur ses fenêtres ?","choices":["Lyon","Rouen","Reims","Nantes"],"answer":0,"explanation":"Depuis le 8 décembre 1852, les Lyonnais remercient la Vierge en illuminant leurs fenêtres : c'est l'origine de la Fête des Lumières."}$j$::jsonb,
      $j${"statement":"Le marché de Noël de Strasbourg est le plus ancien de France.","answer":true,"explanation":"Le « Christkindelsmärik » de Strasbourg existe depuis 1570 : plus de quatre siècles et demi de vin chaud !"}$j$::jsonb,
      $j${"statement":"La plus ancienne mention écrite d'un sapin de Noël se trouve en Alsace.","answer":true,"explanation":"Un registre de Sélestat de 1521 paie des gardes pour surveiller les sapins de la forêt avant Noël. On le voit encore à la Bibliothèque humaniste."}$j$::jsonb,
      $j${"statement":"En Provence, on ne coupe pas la pompe à l'huile au couteau : on la rompt à la main.","answer":true,"explanation":"Comme le Christ rompit le pain, on brise la pompe à l'huile à la main. La couper porterait malheur… et ruinerait l'année !"}$j$::jsonb,
      $j${"statement":"Les papillotes sont une invention marseillaise.","answer":false,"explanation":"Elles sont lyonnaises ! Marseille, elle, est la ville des santons et de la plus vieille foire aux santons, depuis 1803."}$j$::jsonb,
      $j${"statement":"Selon la tradition, on dresse trois nappes pour le gros souper provençal.","answer":true,"explanation":"Trois nappes, trois bougies et trois coupelles de blé de la Sainte-Barbe : le chiffre trois rappelle la Trinité."}$j$::jsonb,
      $j${"statement":"Selon la légende, les boules de Noël en verre sont nées en Moselle, une année sans pommes.","answer":true,"explanation":"En 1858, la sécheresse priva les sapins de leurs pommes décoratives : les verriers de Meisenthal auraient soufflé des boules pour les remplacer."}$j$::jsonb,
      $j${"statement":"Saint Nicolas est le saint patron de la Lorraine.","answer":true,"explanation":"Chaque début décembre, Nancy et Saint-Nicolas-de-Port, où une relique du saint est vénérée, le fêtent en grand défilé."}$j$::jsonb,
      $j${"riddle":"Petit personnage d'argile peint, je peuple les crèches de Provence avec le boulanger et le berger. Qui suis-je ?","hints":["Mon nom veut dire « petit saint »","On me vend dans des foires, à Marseille et à Aubagne"],"answer":"santon","accepted_answers":["santons","un santon","les santons"],"explanation":"Les santons sont nés après la Révolution, quand les crèches d'église étaient interdites : chaque famille fit la sienne à la maison."}$j$::jsonb,
      $j${"riddle":"🕯️🪟💡 Le 8 décembre, mes habitants posent des bougies sur leurs fenêtres. Quelle ville suis-je ?","hints":["Entre Rhône et Saône","On m'appelle la capitale des Gaules"],"answer":"Lyon","explanation":"La Fête des Lumières attire chaque année des millions de visiteurs, mais les lumignons aux fenêtres restent la tradition des Lyonnais."}$j$::jsonb,
      $j${"items":["Nougat noir","Pompe à l'huile","Mendiants","Bûche glacée"],"intruder":3,"explanation":"La bûche glacée est bien plus récente : les vrais 13 desserts provençaux sont nougats, pompe à l'huile, fruits secs, fruits frais et confiseries."}$j$::jsonb,
      $j${"events":["Premier sapin mentionné, à Sélestat","Premier marché de Noël, à Strasbourg","Première boule de verre, à Meisenthal","Secrétariat du Père Noël, à Libourne"],"correct_order":[0,1,2,3],"explanation":"Sélestat 1521, Strasbourg 1570, Meisenthal 1858, Libourne 1967 : quatre siècles et demi de traditions de Noël."}$j$::jsonb
    );

-- 3. Les autres rejoignent la collection 'noel', présentés par le bon personnage

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'qcm', 'cuisine', 'noel', 2, $j${"question":"Quelle ville est surnommée la capitale du marron glacé ?","choices":["Privas","Agen","Cavaillon","Grasse"],"answer":0,"explanation":"Privas, en Ardèche, confit les châtaignes de ses montagnes : le marron glacé y est roi à chaque fin d'année."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"question":"Quelle ville est surnommée la capitale du marron glacé ?","choices":["Privas","Agen","Cavaillon","Grasse"],"answer":0,"explanation":"Privas, en Ardèche, confit les châtaignes de ses montagnes : le marron glacé y est roi à chaque fin d'année."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'cuisine'
  where payload = $j${"question":"Quelle ville est surnommée la capitale du marron glacé ?","choices":["Privas","Agen","Cavaillon","Grasse"],"answer":0,"explanation":"Privas, en Ardèche, confit les châtaignes de ses montagnes : le marron glacé y est roi à chaque fin d'année."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'qcm', 'legendes', 'noel', 2, $j${"question":"Dans quelle ville La Poste répond-elle aux lettres adressées au Père Noël ?","choices":["Rovaniemi","Libourne","Strasbourg","Lourdes"],"answer":1,"explanation":"Depuis 1967, le secrétariat du Père Noël est installé à Libourne, en Gironde : il répond à plus d'un million de lettres chaque année."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"question":"Dans quelle ville La Poste répond-elle aux lettres adressées au Père Noël ?","choices":["Rovaniemi","Libourne","Strasbourg","Lourdes"],"answer":1,"explanation":"Depuis 1967, le secrétariat du Père Noël est installé à Libourne, en Gironde : il répond à plus d'un million de lettres chaque année."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'legendes'
  where payload = $j${"question":"Dans quelle ville La Poste répond-elle aux lettres adressées au Père Noël ?","choices":["Rovaniemi","Libourne","Strasbourg","Lourdes"],"answer":1,"explanation":"Depuis 1967, le secrétariat du Père Noël est installé à Libourne, en Gironde : il répond à plus d'un million de lettres chaque année."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'qcm', 'geographie', 'noel', 1, $j${"question":"Quelle région française est la première productrice de sapins de Noël ?","choices":["Le Morvan","La Camargue","La Beauce","Le Médoc"],"answer":0,"explanation":"Dans le Morvan, en Bourgogne, des milliers d'hectares de sapins sont coupés chaque hiver pour les salons de toute la France."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"question":"Quelle région française est la première productrice de sapins de Noël ?","choices":["Le Morvan","La Camargue","La Beauce","Le Médoc"],"answer":0,"explanation":"Dans le Morvan, en Bourgogne, des milliers d'hectares de sapins sont coupés chaque hiver pour les salons de toute la France."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"question":"Quelle région française est la première productrice de sapins de Noël ?","choices":["Le Morvan","La Camargue","La Beauce","Le Médoc"],"answer":0,"explanation":"Dans le Morvan, en Bourgogne, des milliers d'hectares de sapins sont coupés chaque hiver pour les salons de toute la France."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'qcm', 'fetes', 'noel', 1, $j${"question":"Le mot « réveillon » vient du verbe…","choices":["Rêver","Réveiller","Revenir","Révéler"],"answer":1,"explanation":"On veillait tard, jusqu'à la messe de minuit, puis on se « réveillait » autour d'un repas : le réveillon."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"question":"Le mot « réveillon » vient du verbe…","choices":["Rêver","Réveiller","Revenir","Révéler"],"answer":1,"explanation":"On veillait tard, jusqu'à la messe de minuit, puis on se « réveillait » autour d'un repas : le réveillon."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'fetes'
  where payload = $j${"question":"Le mot « réveillon » vient du verbe…","choices":["Rêver","Réveiller","Revenir","Révéler"],"answer":1,"explanation":"On veillait tard, jusqu'à la messe de minuit, puis on se « réveillait » autour d'un repas : le réveillon."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'true_false', 'fetes', 'noel', 1, $j${"statement":"En France, on s'embrasse sous le gui pour le Nouvel An.","answer":true,"explanation":"« Au gui l'an neuf ! » : la plante sacrée des druides porte bonheur à ceux qui s'embrassent dessous au premier de l'an."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"statement":"En France, on s'embrasse sous le gui pour le Nouvel An.","answer":true,"explanation":"« Au gui l'an neuf ! » : la plante sacrée des druides porte bonheur à ceux qui s'embrassent dessous au premier de l'an."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'fetes'
  where payload = $j${"statement":"En France, on s'embrasse sous le gui pour le Nouvel An.","answer":true,"explanation":"« Au gui l'an neuf ! » : la plante sacrée des druides porte bonheur à ceux qui s'embrassent dessous au premier de l'an."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'true_false', 'cuisine', 'noel', 2, $j${"statement":"Dans le Sud, la galette des rois est une galette feuilletée à la frangipane.","answer":false,"explanation":"Dans le Sud, on mange plutôt une couronne briochée parfumée à la fleur d'oranger et couverte de fruits confits : le gâteau des rois."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"statement":"Dans le Sud, la galette des rois est une galette feuilletée à la frangipane.","answer":false,"explanation":"Dans le Sud, on mange plutôt une couronne briochée parfumée à la fleur d'oranger et couverte de fruits confits : le gâteau des rois."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'cuisine'
  where payload = $j${"statement":"Dans le Sud, la galette des rois est une galette feuilletée à la frangipane.","answer":false,"explanation":"Dans le Sud, on mange plutôt une couronne briochée parfumée à la fleur d'oranger et couverte de fruits confits : le gâteau des rois."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'riddle', 'cuisine', 'noel', 2, $j${"riddle":"Brioche en forme de petit bonhomme, je suis mangé en Alsace le jour de la Saint-Nicolas. Qui suis-je ?","hints":["Mon nom alsacien veut dire « petit homme »","Ça commence par « Man »"],"answer":"mannele","accepted_answers":["manele","mannala","manala","männele","männala"],"explanation":"Le mannele, ou manala, se trempe dans un chocolat chaud le 6 décembre. Ses raisins secs lui font des yeux et des boutons."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"riddle":"Brioche en forme de petit bonhomme, je suis mangé en Alsace le jour de la Saint-Nicolas. Qui suis-je ?","hints":["Mon nom alsacien veut dire « petit homme »","Ça commence par « Man »"],"answer":"mannele","accepted_answers":["manele","mannala","manala","männele","männala"],"explanation":"Le mannele, ou manala, se trempe dans un chocolat chaud le 6 décembre. Ses raisins secs lui font des yeux et des boutons."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'cuisine'
  where payload = $j${"riddle":"Brioche en forme de petit bonhomme, je suis mangé en Alsace le jour de la Saint-Nicolas. Qui suis-je ?","hints":["Mon nom alsacien veut dire « petit homme »","Ça commence par « Man »"],"answer":"mannele","accepted_answers":["manele","mannala","manala","männele","männala"],"explanation":"Le mannele, ou manala, se trempe dans un chocolat chaud le 6 décembre. Ses raisins secs lui font des yeux et des boutons."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'riddle', 'cuisine', 'noel', 2, $j${"riddle":"🍯⚪⚫ Je suis blanc ou noir, au miel et aux amandes, et je fais partie des 13 desserts. Ma capitale est Montélimar. Qui suis-je ?","hints":["Je colle un peu aux dents","Ça commence par N"],"answer":"nougat","accepted_answers":["le nougat","nougats"],"explanation":"Le nougat blanc représente le bien, le noir (au miel cuit) le mal : on les sert tous les deux parmi les 13 desserts."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"riddle":"🍯⚪⚫ Je suis blanc ou noir, au miel et aux amandes, et je fais partie des 13 desserts. Ma capitale est Montélimar. Qui suis-je ?","hints":["Je colle un peu aux dents","Ça commence par N"],"answer":"nougat","accepted_answers":["le nougat","nougats"],"explanation":"Le nougat blanc représente le bien, le noir (au miel cuit) le mal : on les sert tous les deux parmi les 13 desserts."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'cuisine'
  where payload = $j${"riddle":"🍯⚪⚫ Je suis blanc ou noir, au miel et aux amandes, et je fais partie des 13 desserts. Ma capitale est Montélimar. Qui suis-je ?","hints":["Je colle un peu aux dents","Ça commence par N"],"answer":"nougat","accepted_answers":["le nougat","nougats"],"explanation":"Le nougat blanc représente le bien, le noir (au miel cuit) le mal : on les sert tous les deux parmi les 13 desserts."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'riddle', 'legendes', 'noel', 2, $j${"riddle":"🎄🎁📜 On m'écrit chaque année par millions, et mon courrier arrive à Libourne. Qui suis-je ?","hints":["Il a une barbe blanche","Il passe par la cheminée"],"answer":"Père Noël","accepted_answers":["le père noël","pere noel","papa noël","papa noel"],"explanation":"Depuis 1962, La Poste répond à chaque enfant qui écrit au Père Noël, même sans timbre : il suffit d'écrire « Père Noël » sur l'enveloppe."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"riddle":"🎄🎁📜 On m'écrit chaque année par millions, et mon courrier arrive à Libourne. Qui suis-je ?","hints":["Il a une barbe blanche","Il passe par la cheminée"],"answer":"Père Noël","accepted_answers":["le père noël","pere noel","papa noël","papa noel"],"explanation":"Depuis 1962, La Poste répond à chaque enfant qui écrit au Père Noël, même sans timbre : il suffit d'écrire « Père Noël » sur l'enveloppe."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'legendes'
  where payload = $j${"riddle":"🎄🎁📜 On m'écrit chaque année par millions, et mon courrier arrive à Libourne. Qui suis-je ?","hints":["Il a une barbe blanche","Il passe par la cheminée"],"answer":"Père Noël","accepted_answers":["le père noël","pere noel","papa noël","papa noel"],"explanation":"Depuis 1962, La Poste répond à chaque enfant qui écrit au Père Noël, même sans timbre : il suffit d'écrire « Père Noël » sur l'enveloppe."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'intruder', 'legendes', 'noel', 1, $j${"items":["Saint Nicolas","Père Fouettard","Christkindel","Marianne"],"intruder":3,"explanation":"Marianne représente la République. Les trois autres apportent cadeaux… ou punitions, aux enfants de l'Est de la France."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"items":["Saint Nicolas","Père Fouettard","Christkindel","Marianne"],"intruder":3,"explanation":"Marianne représente la République. Les trois autres apportent cadeaux… ou punitions, aux enfants de l'Est de la France."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'legendes'
  where payload = $j${"items":["Saint Nicolas","Père Fouettard","Christkindel","Marianne"],"intruder":3,"explanation":"Marianne représente la République. Les trois autres apportent cadeaux… ou punitions, aux enfants de l'Est de la France."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'intruder', 'cuisine', 'noel', 2, $j${"items":["Marrons glacés de Privas","Pain d'épices de Dijon","Papillotes de Lyon","Rillettes du Mans"],"intruder":3,"explanation":"Les rillettes du Mans sont un délice, mais pas une douceur de Noël : les trois autres finissent dans les boîtes à friandises des fêtes."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"items":["Marrons glacés de Privas","Pain d'épices de Dijon","Papillotes de Lyon","Rillettes du Mans"],"intruder":3,"explanation":"Les rillettes du Mans sont un délice, mais pas une douceur de Noël : les trois autres finissent dans les boîtes à friandises des fêtes."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'cuisine'
  where payload = $j${"items":["Marrons glacés de Privas","Pain d'épices de Dijon","Papillotes de Lyon","Rillettes du Mans"],"intruder":3,"explanation":"Les rillettes du Mans sont un délice, mais pas une douceur de Noël : les trois autres finissent dans les boîtes à friandises des fêtes."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'order_dates', 'chroniques', 'noel', 1, $j${"events":["Sainte-Barbe : on sème le blé","Saint-Nicolas","Réveillon de Noël","Épiphanie : on tire les rois"],"correct_order":[0,1,2,3],"explanation":"4 décembre, 6 décembre, 24 décembre, puis le 6 janvier : un mois de fêtes, du blé qui germe jusqu'à la fève."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"events":["Sainte-Barbe : on sème le blé","Saint-Nicolas","Réveillon de Noël","Épiphanie : on tire les rois"],"correct_order":[0,1,2,3],"explanation":"4 décembre, 6 décembre, 24 décembre, puis le 6 janvier : un mois de fêtes, du blé qui germe jusqu'à la fève."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'chroniques'
  where payload = $j${"events":["Sainte-Barbe : on sème le blé","Saint-Nicolas","Réveillon de Noël","Épiphanie : on tire les rois"],"correct_order":[0,1,2,3],"explanation":"4 décembre, 6 décembre, 24 décembre, puis le 6 janvier : un mois de fêtes, du blé qui germe jusqu'à la fève."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 1, $j${"cible":"ville","question":"Place sur la carte la ville du plus vieux marché de Noël de France.","ville":"Strasbourg","answer":"67482","explanation":"Strasbourg, au bord du Rhin, accueille son Christkindelsmärik depuis 1570."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place sur la carte la ville du plus vieux marché de Noël de France.","ville":"Strasbourg","answer":"67482","explanation":"Strasbourg, au bord du Rhin, accueille son Christkindelsmärik depuis 1570."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place sur la carte la ville du plus vieux marché de Noël de France.","ville":"Strasbourg","answer":"67482","explanation":"Strasbourg, au bord du Rhin, accueille son Christkindelsmärik depuis 1570."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 1, $j${"cible":"ville","question":"Place Lyon, la ville de la Fête des Lumières.","ville":"Lyon","answer":"69123","explanation":"Lyon, au confluent du Rhône et de la Saône, s'illumine chaque 8 décembre."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Lyon, la ville de la Fête des Lumières.","ville":"Lyon","answer":"69123","explanation":"Lyon, au confluent du Rhône et de la Saône, s'illumine chaque 8 décembre."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Lyon, la ville de la Fête des Lumières.","ville":"Lyon","answer":"69123","explanation":"Lyon, au confluent du Rhône et de la Saône, s'illumine chaque 8 décembre."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 2, $j${"cible":"ville","question":"Place Libourne, où le Père Noël reçoit son courrier.","ville":"Libourne","answer":"33243","explanation":"Libourne, près de Bordeaux et de Saint-Émilion, trie chaque année plus d'un million de lettres au Père Noël."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Libourne, où le Père Noël reçoit son courrier.","ville":"Libourne","answer":"33243","explanation":"Libourne, près de Bordeaux et de Saint-Émilion, trie chaque année plus d'un million de lettres au Père Noël."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Libourne, où le Père Noël reçoit son courrier.","ville":"Libourne","answer":"33243","explanation":"Libourne, près de Bordeaux et de Saint-Émilion, trie chaque année plus d'un million de lettres au Père Noël."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 2, $j${"cible":"ville","question":"Place Montélimar, la capitale du nougat.","ville":"Montélimar","answer":"26198","explanation":"Montélimar, dans la Drôme, au bord du Rhône : la porte de la Provence et de ses 13 desserts."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Montélimar, la capitale du nougat.","ville":"Montélimar","answer":"26198","explanation":"Montélimar, dans la Drôme, au bord du Rhône : la porte de la Provence et de ses 13 desserts."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Montélimar, la capitale du nougat.","ville":"Montélimar","answer":"26198","explanation":"Montélimar, dans la Drôme, au bord du Rhône : la porte de la Provence et de ses 13 desserts."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 2, $j${"cible":"ville","question":"Place Privas, la capitale du marron glacé.","ville":"Privas","answer":"07186","explanation":"Privas, préfecture de l'Ardèche, au pays des châtaigniers."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Privas, la capitale du marron glacé.","ville":"Privas","answer":"07186","explanation":"Privas, préfecture de l'Ardèche, au pays des châtaigniers."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Privas, la capitale du marron glacé.","ville":"Privas","answer":"07186","explanation":"Privas, préfecture de l'Ardèche, au pays des châtaigniers."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 2, $j${"cible":"ville","question":"Place Saint-Nicolas-de-Port, où l'on vénère saint Nicolas.","ville":"Saint-Nicolas-de-Port","answer":"54483","explanation":"À deux pas de Nancy, sa grande basilique accueille chaque décembre la procession du saint patron des Lorrains."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Saint-Nicolas-de-Port, où l'on vénère saint Nicolas.","ville":"Saint-Nicolas-de-Port","answer":"54483","explanation":"À deux pas de Nancy, sa grande basilique accueille chaque décembre la procession du saint patron des Lorrains."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Saint-Nicolas-de-Port, où l'on vénère saint Nicolas.","ville":"Saint-Nicolas-de-Port","answer":"54483","explanation":"À deux pas de Nancy, sa grande basilique accueille chaque décembre la procession du saint patron des Lorrains."}$j$::jsonb;

insert into public.game_items (game_type, theme, collection, difficulty, payload)
select 'carte', 'geographie', 'noel', 1, $j${"cible":"ville","question":"Place Dijon, la ville du pain d'épices.","ville":"Dijon","answer":"21231","explanation":"Dijon, capitale des ducs de Bourgogne : moutarde l'été, pain d'épices l'hiver."}$j$::jsonb
where not exists (select 1 from public.game_items where payload = $j${"cible":"ville","question":"Place Dijon, la ville du pain d'épices.","ville":"Dijon","answer":"21231","explanation":"Dijon, capitale des ducs de Bourgogne : moutarde l'été, pain d'épices l'hiver."}$j$::jsonb);
update public.game_items set collection = 'noel', theme = 'geographie'
  where payload = $j${"cible":"ville","question":"Place Dijon, la ville du pain d'épices.","ville":"Dijon","answer":"21231","explanation":"Dijon, capitale des ducs de Bourgogne : moutarde l'été, pain d'épices l'hiver."}$j$::jsonb;
