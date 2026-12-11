// Interface text in English and Arabic (KU National Day site addition).
// The map uses config.locale ('en' or 'ar'); booth names come from the data (name, nameAr).
const STRINGS={
 en:{
  venue:'Kingdom University · 2026',title:'National Day event map',region:'Kingdom University National Day event map',
  find:'Find a shop or activity',clearSearch:'Clear search',directory:'Directory',
  model:'Interactive event model. Arrow keys pan, plus and minus zoom. The event entrance is at the upper-row university gate. Use the directory for keyboard destination selection.',
  mapView:'Map view',view3d:'3D',plan:'Plan',drag:'Drag to pan',scroll:'Scroll to zoom',allNames:'Show all names',
  rotate:'Rotate map',reset:'Reset view',full:'Fullscreen',zoomOut:'Zoom out',zoomIn:'Zoom in',
  dirList:'Location directory',closeDir:'Close directory',details:'Destination details',legend:'Map legend',filterBy:'Filter places by category',
  all:'All locations',results:'Search results',
  noMatchCat:'No matches in this category. Choose All locations or try another name.',
  noMatch:'No matches. Try a vendor name or a category, such as coffee.',
  upper:'Upper row',lower:'Lower row',central:'Central road',closeCard:'Close destination details',
  menu:'Menu',prices:'Prices',phone:'Phone',hours:'Opening hours',schedule:'Schedule',website:'Website',instagram:'Instagram',
  directions:'Get directions',from:'From ',selectedPoint:'selected map point',routeNote:'Preliminary walking route · Confirm paths on site.',
  clearRoute:'Clear route',start:'Starting location',chooseLoc:'Choose a location…',pickNote:'Tap a booth or a clear point on the central road.',
  chooseOnMap:'Choose on map',cancel:'Cancel directions',differentStart:'Choose a different starting location.',
  noPath:'No walking path connects these points in this plan.',clearPoint:'Choose a clear point on the central road.',
  fullNA:'Fullscreen is unavailable in this embed.',planOn:'Plan view is active.'
 },
 ar:{
  venue:'جامعة المملكة · 2026',title:'خريطة فعالية اليوم الوطني',region:'خريطة فعالية اليوم الوطني في جامعة المملكة',
  find:'ابحث عن محل أو نشاط',clearSearch:'مسح البحث',directory:'الدليل',
  model:'نموذج تفاعلي للفعالية. حرّك الخريطة بمفاتيح الأسهم، وكبّر أو صغّر بمفتاحي الزائد والناقص. مدخل الفعالية عند بوابة الجامعة في الصف العلوي. استخدم الدليل لاختيار وجهة بلوحة المفاتيح.',
  mapView:'عرض الخريطة',view3d:'3D',plan:'مخطط',drag:'اسحب للتحريك',scroll:'مرّر للتكبير',allNames:'إظهار كل الأسماء',
  rotate:'تدوير الخريطة',reset:'إعادة ضبط العرض',full:'ملء الشاشة',zoomOut:'تصغير',zoomIn:'تكبير',
  dirList:'دليل المواقع',closeDir:'إغلاق الدليل',details:'تفاصيل الوجهة',legend:'مفتاح الخريطة',filterBy:'تصفية الأماكن حسب الفئة',
  all:'كل المواقع',results:'نتائج البحث',
  noMatchCat:'لا توجد نتائج في هذه الفئة. اختر «كل المواقع» أو جرّب اسمًا آخر.',
  noMatch:'لا توجد نتائج. جرّب اسم محل أو فئة، مثل القهوة.',
  upper:'الصف العلوي',lower:'الصف السفلي',central:'الطريق الأوسط',closeCard:'إغلاق تفاصيل الوجهة',
  menu:'القائمة',prices:'الأسعار',phone:'الهاتف',hours:'ساعات العمل',schedule:'الجدول',website:'الموقع الإلكتروني',instagram:'إنستغرام',
  directions:'احصل على الاتجاهات',from:'من: ',selectedPoint:'نقطة محددة على الخريطة',routeNote:'مسار مشي تقريبي · تأكّد من الممرات في الموقع.',
  clearRoute:'مسح المسار',start:'نقطة البداية',chooseLoc:'اختر موقعًا…',pickNote:'اضغط على ركن أو على نقطة خالية في الطريق الأوسط.',
  chooseOnMap:'اختر على الخريطة',cancel:'إلغاء الاتجاهات',differentStart:'اختر نقطة بداية مختلفة.',
  noPath:'لا يوجد مسار مشي يربط هاتين النقطتين في هذا المخطط.',clearPoint:'اختر نقطة خالية في الطريق الأوسط.',
  fullNA:'ملء الشاشة غير متاح هنا.',planOn:'عرض المخطط مفعّل.'
 }
};
// Arabic counting of metres: 1 متر واحد, 2 متران, 3–10 أمتار, 11–99 مترًا, 100 متر (by the last two digits above 100)
const arMetres=n=>{const m=n>=100?n%100:n;return n===1?'متر واحد':n===2?'متران':m>=3&&m<=10?n+' أمتار':m>=11?n+' مترًا':n+' متر';};
// Numbers and plurals: "Approx. 85 m", "41 locations", "Route ready …", "12 search results", logo alt text
const FORMAT={
 en:{metres:n=>n+' m',approx:n=>'Approx. '+n+' m',ready:n=>'Route ready. Approximately '+n+' metres.',
  places:n=>n+' '+(n===1?'location':'locations'),found:n=>n+' search results',logo:name=>name+' logo'},
 ar:{metres:n=>n+' م',approx:n=>'حوالي '+n+' م',ready:n=>'المسار جاهز. المسافة حوالي '+arMetres(n)+'.',
  places:n=>n===0?'لا توجد مواقع':n===1?'موقع واحد':n===2?'موقعان':n>=3&&n<=10?n+' مواقع':n+' موقعًا',found:n=>'نتائج البحث: '+n,logo:name=>'شعار '+name}
};
