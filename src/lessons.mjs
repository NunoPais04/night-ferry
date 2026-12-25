// Supervised conversations for a closed action vocabulary. The natural
// language only specifies order and whether a bicycle must be accepted.
// Time, date and direction come from the form and never need to be guessed.
const earliest=[
  "Which is the next ferry","Show the first sailing","Next","Get me the earliest crossing",
  "Find the soonest boat","When can I leave","Can I get a ferry","When is the next boat",
  "Find my first departure","I want to go as soon as possible","What leaves next",
  "Primeiro barco","Próximo ferry","Qual é a próxima travessia","A que horas sai o barco",
  "Mostra a primeira saída","Quero ir quanto antes","Qual o próximo barco","A próxima partida"
];
const latest=[
  "When is the last ferry","Show me the latest crossing","Take the last one",
  "How late can I leave","Final sailing please","Find the last departure","Latest boat",
  "The last one in the window","Last","Final ferry","Latest departure",
  "Qual é o último barco","Último ferry","Mostra a última travessia","Última partida",
  "Quero a última saída","O mais tarde possível","O último dos barcos"
];
const carrying=[
  "with a bike","that takes bicycles","for me and my bike","with my bicycle",
  "allowing a cycle","where bikes are allowed","for cyclists","taking a bicycle",
  "com bicicleta","que aceita bicicletas","com a minha bici","para mim e a minha bicicleta",
  "com uma bike","para ciclistas","para levar a bicicleta"
];
const asks=[
  "What is the price","Is there parking","Reserve a ticket","Buy two tickets",
  "How much does the crossing cost","A train to the airport","Can I book it",
  "Is the boat on time","How do I pay for my bike","Is there a cafe","Are dogs allowed",
  "Where is the terminal","Cancel my reservation","Tomorrow at six","Lunch now",
  "Quanto custa o bilhete","Reservar viagem","Comprar bilhetes","Onde fica o cais",
  "Aceitam cães","Preciso de uma reserva","Quando chega o autocarro","Vai chover",
  "Will it rain","Tell me a story","Hello","Amanhã","Onde estão as bicicletas"
];

export function* examples() {
  for(const [sentences,selector] of [[earliest,"first"],[latest,"last"]]) {
    for(const text of sentences) {
      // A bare question is more common than a question with a constraint.
      for(let i=0;i<4;i++) yield [text,["sailings",selector,"report"]];
      for(const appendix of carrying) {
        const pt=/[áéíóúãõç]|^(Qual|A que|Quero|Primeiro)/i.test(text);
        const ptExtra=/^(com|que|para)/.test(appendix);
        if(pt!==ptExtra) continue;
        yield [text+" "+appendix,["sailings","bikes",selector,"report"]];
        if(text.split(" ").length<4) yield [appendix+", "+text,["sailings","bikes",selector,"report"]];
      }
    }
  }
  for(const prompt of ["Bike","Bicycle","Bikes","Posso levar bicicleta","Can I take my bike",
    "A boat with a bicycle","Can I bring a bicycle on the ferry","Levo uma bicicleta","Ferry for cyclists"]) {
    yield [prompt,["sailings","bikes","first","report"]];
  }
  for(const prompt of asks) for(let i=0;i<4;i++) yield [prompt,["clarify"]];
}
// Keep the original examples unchanged. Add contrast sets in which one
// word changes the right endpoint, with balanced bicycle and plain variants.
export function* corrections() {
  const groups=[
    [["próximo","último"],["A que horas sai o _ ferry","Onde vejo o _ barco","O _ por favor","Apanhar o _ transporte"]],
    [["primeira","última"],["A que horas sai a _ embarcação","A _ viagem disponível","Quando começa a _ travessia","Diga a _ partida"]],
    [["first","last"],["Where is the _ boat","What time is the _ crossing","Tell me the _ one","What is the _ ferry"]],
    [["earliest","latest"],["I want the _ boat","Find the _ departure","Can I get the _ service","I need the _ sailing"]]
  ];
  for(const [[a,b],frames] of groups) {
    const pt=a.startsWith("p");
    const variants=pt?["","com uma bicicleta","para ciclistas","com bici","para a minha bike"]:["","with my bike","for a cyclist","with a cycle","taking bicycles"];
    for(const frame of frames) for(const [w,sel] of [[a,"first"],[b,"last"]]) {
      const phrase=frame.replace("_",w);
      for(let rep=0;rep<4;rep++) yield [phrase,["sailings",sel,"report"]];
      for(const suffix of variants.slice(1)) yield [phrase+" "+suffix,["sailings","bikes",sel,"report"]];
    }
  }
  for(const [q,sel] of [
    ["Até que horas posso viajar","last"],["Saída no fim da noite","last"],
    ["Sair mais tarde","last"],["O barco final","last"],["Que horas são as últimas saídas","last"],
    ["A primeira ligação","first"],["Barco seguinte","first"],["O mais cedo possível","first"],
    ["Partir já","first"],["Queria um barco","first"]
  ]) {
    for(let i=0;i<3;i++) {
      yield [q,["sailings",sel,"report"]];
      yield [q+" de bicicleta",["sailings","bikes",sel,"report"]];
    }
  }
}
