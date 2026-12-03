/** `@media print`: só a folha (`#exam-sheet`) sai na impressão, nos dois construtores. */
export const ESTILO_IMPRESSAO = `@media print{body *{visibility:hidden}#exam-sheet,#exam-sheet *{visibility:visible}#exam-sheet{position:absolute;left:0;top:0;width:100%;box-shadow:none}.exam-preview{display:block!important}@page{size:A4;margin:10mm}}`;
