// Separate 10-minute passes over one equal-area grid. Illustrative patterns.
export const field={rows:4,cols:6,test:10,loss:30,budget:690,ceiling:730,target:350,zones:[
  {flow:18,max:20,depth:[
    390,360,210, 70, 10,  0,
    460,410,240, 80, 20,  0,
    430,370,220, 60, 20,  0,
    350,330,180, 50, 10,  0]},
  {flow:21,max:20,depth:[
     30,130,310,380,150, 50,
     60,170,420,410,210, 70,
     30,120,270,250,130, 30,
     10, 40,100,110, 60, 10]},
  {flow:16,max:20,depth:[
      0,  0, 40,130,290,310,
      0, 20, 60,170,310,370,
      0, 10, 60,150,280,350,
      0,  0, 10,100,250,300]},
  {flow:14,max:20,depth:[
      0, 10, 30, 30, 10,  0,
     10, 40,110,120, 40, 10,
     40,120,260,250,130, 40,
     80,190,360,380,170, 70]}
]}
export const samples={field,blocked:{...field,ceiling:450,target:400},outage:{...field,loss:100,target:100}}
// NMSU H-510, 24 aggregate volumes in mL, original order.
export const volumes=[13,35,40,29,39,41,45,45,30,35,47,35,79,79,50,35,17,22,28,46,67,78,42,53]
