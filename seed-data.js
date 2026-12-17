(function (global) {
  const routeGroups = {
    'Rota Salão': [
      'Validades sanitizantes', 'Ketchup bag', 'Banheiros', 'Salão',
      'Área de crianças', 'Mesas (limpeza e estocagem)', 'Escadas'
    ],
    'Balcão': [
      'Cookies baunilha', 'Cookies chocolate', 'Calda pistache', 'Calda Ovomaltine',
      'Leite em pó', 'KitKat', 'Biju (caixa)', 'Leite (expositor)',
      'Chocolate em pó (os dois)', 'Xaropes (todos)', 'Suco sazonal', 'Molhos nuggets',
      'Saleiros', 'Cheddar Pouch', 'Bacon triturado', 'Ketchup sachê',
      'Mostarda sachê', 'Açúcar sachê', 'Adoçante sachê', 'Molho Caesar sachê',
      'Quadro validade DESSERT', 'Quadro validade complementos DESSERT',
      'Quadro validade leite', 'Quadro validades suco'
    ],
    'Cozinha': [
      'Quadro validades condimentos', 'Quadro validades molhos lado 1 e 2',
      'Quadro validades tomate', 'Quadro de validades break', 'Quadro validades tortas',
      'Quadro validades carnes brancas', 'Quadro validades carnes vermelhas',
      'Validade dos pães', 'Maionese Pouch', 'Molho Cheddar', 'Geleia defumada FIFO',
      'Sal pimenta', 'Cebola empanada', 'Manteiga FIFO', 'Pote manteiga', 'Ovos',
      'Queijo cheddar ambientado', 'Queijo emental ambientado', 'Bacon triturado',
      'Cheddar Pouch', 'Farofa defumada'
    ],
    'Câmara congelados': ['Pão de queijo'],
    'Câmara resfriados': [
      'Cebola desidratada', 'Cebola shoyu', 'Cheddar Pouch', 'Molho Cheddar',
      'Queijo refrigerado', 'Rocks', 'Amendoim', 'Cebola empanada', 'Cebola',
      'Gotas de chocolate', 'Picles', 'Suco de uva', 'Suco de laranja',
      'Suco sazonal', 'Alface', 'Leite', 'Ovos', 'Chantilly', 'Bacon',
      'Quadro validades resfriados', 'Quadro validade congelados',
      'Quadro validade estoque seco', 'Café grão'
    ]
  };

  const stockDryItems = [
    'ARROZ', 'AMENDOIM', 'AZEITE', 'AÇÚCAR', 'ADOÇANTE', 'BATATA DOCE',
    'BATATA COM TEMPERO', 'BIJU BAUNILHA', 'CAFÉ MOÍDO', 'CAFÉ EM GRÃOS',
    'CARNE MOÍDA', 'CASCÃO', 'CASQUINHA', 'CASQUINHA BLACK',
    'CENOURA COM ERVILHA', 'CEBOLA DESIDRATADA', 'CEBOLA SHOYO',
    'CEBOLA EMPANADA', 'CHOCOLATE EM PÓ', 'COBERTURA CHOCOLATE',
    'COBERTURA MORANGO', 'COBERTURA CARAMELO', 'FAROFA', 'FEIJÃO CARIOCA',
    'FEIJÃO PRETO', 'GORDURA', 'KETCHUP BAG', 'KETCHUP POUCH',
    'KETCHUP SACHET', 'MC MIX PAÇOCA', 'MILHO', 'MOLHO CBO', 'MOLHO TASTY',
    'MOLHO BIGMAC', 'MOLHO MAIONESE', 'MOLHO MEQUINESE',
    'MOLHO SWEET BARBECUE', 'MOLHO NUGGETS BARBECUE', 'MOLHO N RANCH',
    'MOLHO NUGGETS CAIPIRA', 'MOLHO NUGGETS AGRIDOCE', 'MOLHO CAESER',
    'MOSTARDA POUCH', 'MOSTARDA SACHET', 'OVOMALTINE FLOCOS',
    'OVOMALTINE ROCKS', 'PEPINO', 'SAL PIMENTA', 'SAL CISNE', 'SAL SACHET',
    'VINAGRE', 'XAROPE MACADÂMIA'
  ];

  const clean = value => String(value).normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ').trim();

  function apply(state) {
    state.settings ||= {};
    if (state.settings.initialRouteAndStockSeedV10_1) return false;
    state.routes ||= [];
    state.routeCats ||= [];
    state.checks ||= {};

    for (const [category, names] of Object.entries(routeGroups)) {
      if (!state.routeCats.includes(category)) state.routeCats.push(category);
      for (const name of names) {
        const exists = state.routes.some(route =>
          clean(route.name) === clean(name) &&
          (route.categories || []).some(existingCategory => clean(existingCategory) === clean(category))
        );
        if (!exists) {
          const slug = `${clean(category)}-${clean(name)}`.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          state.routes.push({ id: `seed-v10-${slug}`, name, categories: [category], checkedBy: [] });
        }
      }
    }

    state.checks['Estoque seco'] ||= [];
    for (const name of stockDryItems) {
      const exists = state.checks['Estoque seco'].some(item => clean(item.name) === clean(name));
      if (!exists) {
        const slug = clean(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        state.checks['Estoque seco'].push({ id: `seed-v10-check-${slug}`, name, date: '', done: false });
      }
    }

    state.settings.initialRouteAndStockSeedV10_1 = true;
    return true;
  }

  // v11: rota hora a hora, listas das câmaras (dupla checagem) e padrão "Quadro Validade: ..."
  const hourlyRoute = [
    'Bacon triturado', 'Molho cheddar', 'Cheddar pouch',
    'Quadro validades: casquinha', 'Quadro validades: colosso', 'Quadro validades: tortas',
    'Quadro validade: carnes brancas', 'Quadro validade: carne 10', 'Quadro validade: carne 4',
    'Quadro validade: ceboleiros', 'Quadro validade: tomate', 'Quadro validade: molhos',
    'Quadro validade: condimentos', 'Quadro validade: breaks',
    'Queijos refrigerados', 'Câmara resfriados'
  ];

  const freezerItems = [
    'BACON EM TIRAS', 'BOLO', 'CARNE CRISPY', 'CARNE CHICKEN', 'CARNE JR', 'CARNE GRIL',
    'CARNE NUGGATS', 'CARNE REGULAR', 'CARNE QUARTERÃO', 'CARNE TASTY', 'CARNE PICANHA',
    'FRITAS', 'PÃO CLUB', 'PÃO BIG', 'PÃO TASTY', 'PÃO CHEDDAR', 'PÃO REGULAR',
    'TORTA BANANA', 'TORTA MAÇÃ', 'QUEIJO EMPANADO', 'Pão quarteirão', 'pão de Queijo',
    'cookie chocolate', 'cookie baunilha'
  ];

  const coolerItems = [
    'ÁGUA MINERAL 350ML', 'ÁGUA MINERAL 500 ML', 'ALFACE AMERICANA', 'ALFACE CRESPA',
    'CEBOLA FRESCA', 'DANONE', 'FRUTA FABRICAÇÃO', 'MIX DE BAUNILHA', 'MIX DE CHOCOLATE',
    'QUEIJO CHEDDAR', 'QUEIJO EMENTAL', 'SUCO LARANJA', 'SUCO UVA', 'SUCO MARACUJÁ',
    'SUCO ICE TEA LEÃO', 'TOMATE FABRICAÇÃO', 'GOTAS DE CHOCOLATE', 'MOLHO CHEDDAR',
    'MOLHO CHEDDAR POUCH', 'COCA COLA LATA', 'COCA COLA ZERO LATA'
  ];

  function normQuadro(name) {
    const m = /^\s*quadros?\s+(?:de\s+)?validades?\s*:?\s*(.+)$/i.exec(String(name));
    if (!m) return name;
    let t = m[1].trim().toLowerCase();
    t = t.charAt(0).toUpperCase() + t.slice(1);
    t = t.replace(/\bdessert\b/g, 'Dessert');
    return 'Quadro Validade: ' + t;
  }

  function applyV11(state) {
    state.settings ||= {};
    if (state.settings.seedV11) return false;
    state.routes ||= [];
    state.routeCats ||= [];
    state.checks ||= {};
    state.checkCats ||= [];

    const oldName = 'Rota 1h a 1h', hourly = 'Rota hora a hora';
    const i = state.routeCats.indexOf(oldName);
    if (i >= 0 && !state.routeCats.includes(hourly)) {
      state.routeCats[i] = hourly;
      state.routes.forEach(route => { route.categories = (route.categories || []).map(c => c === oldName ? hourly : c); });
    }
    if (!state.routeCats.includes(hourly)) state.routeCats.push(hourly);

    state.routes.forEach(route => { route.name = normQuadro(route.name); });
    for (const raw of hourlyRoute) {
      const name = normQuadro(raw);
      const exists = state.routes.some(route => clean(route.name) === clean(name) && (route.categories || []).includes(hourly));
      if (!exists) {
        const slug = clean(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        state.routes.push({ id: `seed-v11-hora-${slug}`, name, categories: [hourly], checkedBy: [] });
      }
    }

    const lists = { 'Câmara de congelados': freezerItems, 'Câmara de resfriados': coolerItems };
    for (const [category, names] of Object.entries(lists)) {
      if (!state.checkCats.includes(category)) state.checkCats.push(category);
      state.checks[category] ||= [];
      for (const name of names) {
        if (!state.checks[category].some(item => clean(item.name) === clean(name))) {
          const slug = `${clean(category)}-${clean(name)}`.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          state.checks[category].push({ id: `seed-v11-check-${slug}`, name, date: '', done: false });
        }
      }
    }

    state.settings.seedV11 = true;
    return true;
  }


  // v15: checklists pré-pico (texto dos PDFs oficiais), separados das rotas de validade
  const prePeakChecklists = {
    'Checklist Cozinha': [
      'Timer de sanitização programado e funcionando corretamente (controlado no Caderno de Checklist Diário de Segurança do Alimento).',
      'GAP (89 para bacon, 260 para 10:1 e 420 demais carnes), tempo e temperatura das chapas calibrados (teflon em boas condições de uso).',
      'Bandejas e gavetas da UHC em boas condições de uso (gavetas da UHC de carnes brancas identificadas com os clips das cores correspondentes).',
      'Há pegadores suficientes para a operação tanto de carne crua como pronta.',
      'Dispensadores em quantidade correta para cada produto, funcionando e lubrificados nos 2 lados da linha.',
      'Tostadeira com a compressão (5-D), tempo de tostagem (22") e temperatura (293°C) corretos e calibrados. Tostadeira HEBT, placa A, B 271ºC, placa C 254ºC.',
      'Monitor e Bump Bar funcionando corretamente nos dois lados da linha.',
      'Impressora grill funcionando e com bobina.',
      'Vaporizador ligado e funcionando corretamente com a temperatura de 151°C em 12".',
      'Temperatura das fritadeiras e tempo de fritura dos produtos (carnes brancas e tortas) estão calibradas corretamente.',
      'Todas as preventivas diárias foram realizadas.',
      'Layout da UHC e ciclo de tempos corretos (conforme sugestão do book de layout ou último book de lançamento).',
      'Congeladores e refrigeradores portáteis estocados conforme tabela de níveis (24/2) e com controle de tempo de vida secundário.',
      'Níveis: Salada prato, tomates, queijos (todos) ambientados e bacons preparados suficiente para o plantão (de acordo com a tabela de níveis do Controláveis).',
      'Pães dentro do tempo de vida e estocados para o prazo máximo de 2 horas no carrinho. Pães congelados estão datados corretamente.',
      'Há embalagens e lâminas suficiente para o plantão (de acordo com a tabela de níveis do Controláveis).',
      'Molhos estocados em quantidade suficiente para o plantão e com tempo de vida secundário (de acordo com a tabela de níveis do Controláveis).',
      'A mesa está organizada (conforme book de layout ou último book de lançamento), estocada com controle de tempo de vida secundário (placas de tempo de vida) e espelhada nos dois lados da linha.',
      'Panos limpos em quantidade suficiente na área de cozinha.',
      'Todos os funcionários conhecem e aplicam os seus objetivos na estação de cozinha e trabalham como dispositivo de segurança.',
      'Os funcionários estão posicionados de acordo com o guia de posicionamento do Labor.',
      'GCs projetadas para o plantão (tabela de GCs por 1/4 de hora afixada).',
      'Níveis de carnes brancas e vermelhas do Maverick estão afixados na UHC e chapas.',
      'Os equipamentos de segurança (EPI) estão disponíveis e em condição de uso (mangotes, calça, casaco, botas e luvas).',
      'Rotação correta de todos os produtos dentro das câmaras de resfriados e congelados (empilhamento, distância das paredes, tempo de vida, temperatura e giro de estoque).',
      'Há álcool-gel, sabão bactericida e papel toalha disponíveis.',
      'Todos os produtos dentro do tempo de vida e com boa qualidade (produtos abertos todos com tempo de vida secundário).',
      'Verifique a aparência pessoal dos funcionários (crachá, sapatos, unha, cabelo e uniforme limpo e em perfeito estado). E se praticam as premissas de Cooltura de Serviço.'
    ],
    'Checklist Balcão': [
      'Máquina HT funcionando e calibrada, overrun 55 a 65% - ideal 58% e velocidade de extração dos sorvetes de 5 a 7,5 oz em 10 segundos.',
      'Bombas de cobertura funcionando e com a temperatura correta (46°C a 52°C).',
      'Temperatura e tempo da fritura final corretos e calibrados (3\'10" e 168°C).',
      'Bump Bar e KVSs funcionando corretamente. No caso de Dual Point (ORB, Mini ORB e Scanner) funcionando corretamente.',
      'Todos os POS, pin pads e impressoras estão ligados e funcionando corretamente. O equipamento SAT está funcionando corretamente.',
      'Os POS estão atualizados conforme último pacote de atualização enviado para o restaurante.',
      'O Sistema NP6 está em modo de produção primária, verifique nos KVS se a frase "Standard/MFY" está escrita na cor branca.',
      'Verifique se os tablets e os totens estão trancados e a chave em poder do Gerente de Plantão.',
      'Os menus estão atualizados e com layout correto, para menu digital verifique preços e imagens.',
      'Todas as preventivas diárias foram realizadas.',
      'Layout: carrinhos do balcão, POS, mesa OAT e máquina de sorvete, organizados e rotulados (conforme book de Layout ou último book de lançamento).',
      'Layout do expositor refrigerado estocado e organizado de acordo com a tabela de níveis do Controláveis. (conforme book de Layout ou último book de lançamento).',
      'Pranchetas para anotar os pedidos preparadas e estocadas. Caso tenha novas tecnologias (Tablet), carregado e preparado.',
      'Embalagens estocadas (fritura final, ilha central, mesa OAT e máquina de sorvete) de acordo com a tabela de níveis do Controláveis.',
      'Existem bobinas reservas estocadas para reposição nas impressoras e há panos limpos, sanitizados e dobrados em cada caixa e torre.',
      'Há troco suficiente no POS e a gaveta está organizada e rotulada (possui carimbo). Existem bobinas reservas estocadas para reposição nas impressoras.',
      'As bandejas estão limpas, sanitizadas e secas.',
      'Todos os funcionários conhecem e aplicam as técnicas de influência e seus objetivos na estação de serviço, trabalhando os saltos e associados.',
      'Os funcionários estão posicionados de acordo com o guia de posicionamento do Labor.',
      'GCs projetadas para o plantão (tabela de GCs por 1/4 de hora afixada).',
      'O plano de chão está preenchido com os GCs projetados para o plantão.',
      'Níveis de McFritas e Tortas do Maverick afixados nas estações correspondentes.',
      'Todos os produtos dentro do tempo de vida e com boa qualidade (produtos abertos com tempo de vida secundário).',
      'Verifique a aparência pessoal dos funcionários (crachá, sapatos, unha, cabelo e uniforme limpo e em perfeito estado). E se praticam as premissas de Cooltura de Serviço.'
    ],
    'Checklist Bebidas': [
      'Verificar a validade e rotatividade dos produtos. Estão dentro do prazo de validade.',
      'Existe borrifador com sanitizante e pano para sanitização dos engates e dos bags.',
      'A pressão de CO2 nos reguladores de carbonatação é de 7 kg (sistema 1 e 2), nos reguladores de xarope normal dos bags é de 4kg e nos reguladores de xarope zero é de 2,5 kg e para multiplex é de 4,0 kg.',
      'Para o sistema multiplex verificar se o manômetro de pressão de xarope está em 60 psi (a pressão para xarope normal e zero são as mesmas).',
      'As Bombas de Xarope estão sendo alimentadas pelo Compressor de Ar (caso o restaurante possua).',
      'Torre: foi efetuada a limpeza e sanitização dos bicos e difusores.',
      'Torre: verificar a temperatura do refrigerante sistema 1, está entre 1°C a 4°C?',
      'Torre: sistema 2, está entre 1°C a 4°C?',
      'Torre: verificar a brixagem da Coca-Cola normal e Zero (5.2:1 oz).',
      'Torre: verificar a brixagem do Kuat normal, Kuat Zero, Fanta e Sprite Zero (4.2:1 oz).',
      'Torre: todas as válvulas estão com lacres.',
      'Máquina de suco: foi efetuada a limpeza e sanitização dos bicos e misturadores.',
      'Máquina de suco: verificar a brixagem do suco de laranja, maracujá e uva (3:15).',
      'Máquina de suco: verificar a brixagem do chá (3:12).',
      'Máquina de suco: verificar a temperatura do suco (1°C a 7°C).'
    ],
    'Checklist Dessert Center': [
      'Máquina HT: está funcionando o agitador do reservatório da máquina HT.',
      'Máquina HT: suporte de casquinha limpo, sanitizado e funcionando perfeitamente. Possui molas e borrachas de proteção em todas as calhas.',
      'Máquina HT: todas as alavancas de extração possui porca de calibragem.',
      'Máquina HT: possui todos os utensílios necessários (pegador de biju, conchas, dispensadores de complementos McFlurry e McShake).',
      'Máquina HT: está funcionando o batedor sprinner (McShake).',
      'Máquina HT: todas as bombas de cobertura possuem restritores de 2 cm (2 em cada bomba), incluindo as bombas da mesa de complementos.',
      'Mesa de complementos: todos os dispensadores de complementos: amendoim, paçoca, ovomaltine etc estão limpos, sanitizados e funcionando corretamente.',
      'Mesa de complementos: o expositor e frigobar/refrigerador estão limpos e funcionando corretamente.',
      'Caixas (POS): todos os POS, pin pads e impressoras estão ligados e funcionando corretamente (todas as impressoras possuem protetor de lacre). No caso de SAT, o equipamento está funcionando corretamente.',
      'A iluminação interna está limpa e funcionando perfeitamente.',
      'Todas as preventivas de manutenção e limpeza diárias foram realizadas.',
      'Tem casquinha, cascão, coberturas, amendoim, biju, águas e complementos (McFlurry e McShake) estocados para o horário.',
      'Há copos, colheres, canudos, guardanapos e tampas suficientes para o horário.',
      'Há mix de baunilha e chocolate estocados no reservatório suficientes para o horário.',
      'O layout dos equipamentos está sendo cumprido conforme book de layout ou último book de lançamento.',
      'Há sacos para lixo nos baldes de desperdício completo e no incompleto.',
      'Há álcool-gel, sabão bactericida e papel toalha disponíveis.',
      'Há panos limpos e sanitizados para limpeza das áreas.',
      'Tem pá, vassoura e esfregão (só quiosques).',
      'Material POP colocado corretamente, banners limpos e em bom estado de conservação.',
      'Menu limpo, sem feixes de luz, com preços corretos e organizados na sequência de acordo com guia de aplicação.',
      'Há troco suficiente no POS e a gaveta está organizada e rotulada (possui carimbo). Existem bobinas reservas estocadas para reposição nas impressoras.',
      'Todos os funcionários conhecem e sabem como atingir as metas de GCs da estação Dessert Center.',
      'Os funcionários estão posicionados de acordo com o guia de posicionamento do Labor.',
      'Todos os produtos dentro do tempo de vida e com boa qualidade (produtos abertos com tempo de vida secundário).',
      'Todos os funcionários cumprem com a política de aparência pessoal e entregam "sua melhor versão".',
      'Os funcionários praticam o propósito e as premissas da Cooltura de Serviço.'
    ],
    'Checklist Drive-Thru': [
      'Os direcionais estão em perfeito estado de conservação.',
      'Os menus estão em perfeito estado de conservação.',
      'Todos os POS, pin pads e impressoras estão ligados e funcionando corretamente.',
      'Monitor de expedição e Bump Bar ligado e funcionando perfeitamente (Cabine de Entrega).',
      'Possui todos os prismas de 0 a 9 e os mesmos estão limpos e no local correto.',
      'Lixeira com pedal no caixa Drive.',
      'Apoio de pé e cadeiras posicionadas nas cabines (Face, Caixa Drive e COD).',
      'Cofrinhos estão em perfeitas condições e posicionados de maneira correta (Face e Caixa Drive).',
      'Os headsets estão disponíveis e funcionando.',
      'Layout das cabines (Face, Caixa Drive, COD e Entrega) conforme book de layout ou último book de lançamento.',
      'Os molhos de McNuggets, sachês de ketchup e mostarda, guardanapos e canudos, estão estocados em quantidades suficientes para o plantão e posicionados nos locais determinados pelo book de layout.',
      'Copos, canudos, tampas e suporte de copos estocados em quantidade suficiente para o plantão.',
      'Suporte de brindes estão estocados em quantidade suficiente para plantão e posicionados de forma correta.',
      'Prancheta de Pedidos ou Tablets, cardápios, carimbo e calculadora estão posicionados e organizados de acordo com o book de layout.',
      'Todas as cabines possuem placas de identificação posicionadas de maneira correta (Peça Aqui, Pague Aqui e Pegue Aqui).',
      'Há troco suficiente no POS e a gaveta está organizada e rotulada. Existem bobinas reservas estocadas para reposição nas impressoras.',
      'Há panos limpos e sanitizados em todas as cabines.',
      'Todos os funcionários do Drive-Thru conhecem a meta de McExperiência.',
      'Todos os funcionários do Drive-Thru conhecem os objetivos (número de carros, sugestão e sugestiva).',
      'Os funcionários estão posicionados de acordo com o guia de posicionamento do Labor.',
      'Verifique a aparência pessoal dos funcionários (crachá, sapatos, unha, cabelo e uniforme limpo e em perfeito estado). E se praticam as premissas de Cooltura de Serviço.'
    ]
  };

  function applyChecklists(state) {
    state.settings ||= {};
    if (state.settings.seedChecklistsV15) return false;
    state.routes ||= [];
    state.routeCats ||= [];
    for (const [category, names] of Object.entries(prePeakChecklists)) {
      if (!state.routeCats.includes(category)) state.routeCats.push(category);
      names.forEach((name, i) => {
        const exists = state.routes.some(route => clean(route.name) === clean(name) &&
          (route.categories || []).some(c => clean(c) === clean(category)));
        if (!exists) {
          const slug = clean(category).replace(/[^a-z0-9]+/g, '-');
          state.routes.push({ id: `seed-v15-${slug}-${i + 1}`, name, categories: [category], checkedBy: [] });
        }
      });
    }
    state.settings.seedChecklistsV15 = true;
    return true;
  }

  function applyAll(state) {
    const first = apply(state);
    const second = applyV11(state);
    const third = applyChecklists(state);
    return first || second || third;
  }

  global.PlanoSeeds = { apply, applyV11, applyChecklists, prePeakChecklists, applyAll, normQuadro, routeGroups, stockDryItems, hourlyRoute, freezerItems, coolerItems };
})(globalThis);
